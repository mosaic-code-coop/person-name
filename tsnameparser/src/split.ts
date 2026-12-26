import { normalize, foldKey } from './normalize.js';
import { tokenize, joinRaw, type Token } from './tokenize.js';
import { lexicon } from './lexicon/index.js';
import { isAllHan, isAllHangul, segmentHan, segmentHangul } from './detect/script.js';
import { isFamilyFirstLocale } from './locale.js';
import { NameSource, OrderVerdict } from './enums.js';
import { NameParseError, type SplitOptions, type SplitResult } from './types.js';
import type { Partition } from './rules/types.js';
import { matchPatronymic } from './rules/patronymic.js';
import { matchSurnameParticle, matchTwoSurname } from './rules/iberian.js';
import {
  matchWesternisedCjk,
  matchCjkFamilyFirst,
  matchVietnamese,
  matchNativeScript,
} from './rules/cjk.js';
import { defaultWestern } from './rules/western.js';

/** A comma segment's words are all peelable here: generational suffixes OR (comma-only) credentials. */
function isAllCommaSuffix(seg: string): boolean {
  return seg.split(' ').every((w) => {
    const k = foldKey(w);
    return lexicon.suffixes.has(k) || lexicon.credentials.has(k);
  });
}

/** An explicit "Family, Given" comma form: the boundary is given by the comma, not inferred. */
interface CommaForm {
  /** Reordered name to feed the main pipeline (empty when `forced` carries the whole split). */
  text: string;
  /** Suffix/credential tokens peeled from comma segments, appended to the result's suffix. */
  commaSuffix: string;
  /** A resolved split carried straight through, bypassing order inference. */
  forced: { given: string; family: string; prefix: string } | null;
}

const collapseSpaces = (xs: string[]): string => xs.join(' ').replace(/\s+/g, ' ').trim();

/**
 * Normalise comma forms. Two shapes:
 *  - "Family, Given" (one non-suffix segment after the comma) → RESOLVED directly: the WHOLE
 *    pre-comma segment is the family and the post-comma segment the given, regardless of token
 *    count ("Smith, John", "van der Berg, Jan", "García Márquez, Gabriel", "Rossi Bianchi,
 *    Marco", "Smith, John, Jr."). Returned as `forced` so no heuristic can re-truncate the
 *    family. Leading honorifics become the prefix; trailing suffix/credential segments the suffix.
 *  - "Given Family, Suffix" (only suffix/credential segments after the comma) → the pre-comma
 *    name is reordered into `text` for the pipeline, the suffixes peeled into `commaSuffix`.
 * Post-nominal credentials (MBA/RN/…) are peeled ONLY here, in comma context — never from a
 * bare token (so "Léon Mba" keeps Mba as the family). Never leaks a comma into the result.
 */
function reorderCommas(normalized: string): CommaForm {
  if (!normalized.includes(',')) return { text: normalized, commaSuffix: '', forced: null };
  const segs = normalized
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s !== '');
  if (segs.length <= 1) return { text: segs[0] ?? '', commaSuffix: '', forced: null };
  const [main, ...rest] = segs as [string, ...string[]];
  // Honorifics leading the main segment become the prefix ("Dr. Smith, John" → prefix "Dr.").
  const mainTokens = main.split(' ');
  let h = 0;
  while (h < mainTokens.length - 1 && lexicon.honorifics.has(foldKey(mainTokens[h]!))) h++;
  const leadHonorifics = mainTokens.slice(0, h);
  const mainCore = mainTokens.slice(h);
  // Peel trailing suffix/credential tokens off the pre-comma segment ("Smith Jr., John").
  const mainSuffix: string[] = [];
  while (mainCore.length > 1 && isAllCommaSuffix(mainCore[mainCore.length - 1]!)) {
    mainSuffix.unshift(mainCore.pop()!);
  }
  const suffixSegs: string[] = [];
  const nonSuffixSegs: string[] = [];
  for (const seg of rest) (isAllCommaSuffix(seg) ? suffixSegs : nonSuffixSegs).push(seg);
  const commaSuffix = collapseSpaces([...mainSuffix, ...suffixSegs]);
  // "Family, Given": exactly one non-suffix segment after the comma. The comma resolves the
  // boundary, so carry it through verbatim rather than reordering + re-inferring.
  if (nonSuffixSegs.length === 1) {
    return {
      text: '',
      commaSuffix,
      forced: {
        given: nonSuffixSegs[0]!,
        family: collapseSpaces(mainCore),
        prefix: collapseSpaces(leadHonorifics),
      },
    };
  }
  // Otherwise (suffix-only, or a degenerate multi-segment form): reorder into one string and
  // let the main pipeline read it.
  return {
    text: collapseSpaces([...leadHonorifics, ...mainCore, ...nonSuffixSegs]),
    commaSuffix,
    forced: null,
  };
}

function stripAffixes(tokens: Token[]): { prefix: Token[]; core: Token[]; suffix: Token[] } {
  let start = 0;
  let end = tokens.length;
  while (end - start > 1 && lexicon.honorifics.has(tokens[start]!.key)) start++;
  while (end - start > 1 && lexicon.suffixes.has(tokens[end - 1]!.key)) end--;
  return { prefix: tokens.slice(0, start), core: tokens.slice(start, end), suffix: tokens.slice(end) };
}

function singleToken(only: Token): Partition {
  const native = isAllHan(only.raw) || isAllHangul(only.raw);
  if (isAllHan(only.raw)) {
    const seg = segmentHan(only.raw);
    if (seg) {
      return { given: seg.given, family: seg.family, orderVerdict: OrderVerdict.FamilyFirst, reason: 'Han surname-prefix segmentation' };
    }
  }
  if (isAllHangul(only.raw)) {
    const seg = segmentHangul(only.raw);
    if (seg) {
      return { given: seg.given, family: seg.family, orderVerdict: OrderVerdict.FamilyFirst, reason: 'Hangul surname-prefix segmentation' };
    }
  }
  // A single native-script token whose surname we cannot segment out is NOT a confident
  // given-first mononym — the family/given boundary is undetermined, so flag it ambiguous.
  if (native) {
    return {
      given: only.raw,
      family: null,
      orderVerdict: OrderVerdict.Ambiguous,
      reason: 'native-script token; surname boundary not found in the lexicon',
    };
  }
  return { given: only.raw, family: null, orderVerdict: OrderVerdict.GivenFirst, reason: 'mononym — single token, no family name' };
}

/** Core partition from the detection rule stack, honouring locale > lexicon precedence. */
function partition(core: Token[], locale: string | undefined): Partition {
  if (core.length === 1) return singleToken(core[0]!);

  // Parentage markers and native-script order are unambiguous regardless of locale.
  const pat = matchPatronymic(core);
  if (pat) return pat;
  const native = matchNativeScript(core);
  if (native) return native;

  const familyFirstLocale = locale !== undefined && isFamilyFirstLocale(locale);
  const givenFirstLocale = locale !== undefined && !familyFirstLocale;

  if (familyFirstLocale) {
    // Locale asserts family-first: adopted-Western-given and Vietnamese-marker forms still
    // apply; otherwise the first token is the family.
    const wc = matchWesternisedCjk(core);
    if (wc) return wc;
    const vi = matchVietnamese(core);
    if (vi) return vi;
    const first = core[0]!;
    return {
      given: joinRaw(core.slice(1)),
      family: first.raw,
      orderVerdict: OrderVerdict.FamilyFirst,
      reason: `locale "${locale}" is family-first; family = first token "${first.raw}"`,
    };
  }

  if (givenFirstLocale) {
    // Locale asserts given-first/Western: never apply a CJK/Vietnamese family-first flip.
    const sp = matchSurnameParticle(core);
    if (sp) return sp;
    const ts = matchTwoSurname(core);
    if (ts) return ts;
    const dw = defaultWestern(core);
    // The explicit given-first locale resolves the order the fallback left ambiguous.
    return { ...dw, orderVerdict: OrderVerdict.GivenFirst, reason: `${dw.reason}; locale "${locale}" asserts given-first` };
  }

  // No locale hint: lexicon-driven rule stack.
  const rules: Array<Partition | null> = [
    matchWesternisedCjk(core),
    matchVietnamese(core),
    matchCjkFamilyFirst(core),
    matchSurnameParticle(core),
    matchTwoSurname(core),
  ];
  for (const r of rules) {
    if (r) return r;
  }
  return defaultWestern(core);
}

export function split(fullName: string, opts: SplitOptions = {}): SplitResult {
  if (typeof fullName !== 'string') {
    throw new NameParseError('split() requires a string');
  }
  const { text, commaSuffix, forced } = reorderCommas(normalize(fullName));

  // "Family, Given" comma form: the comma resolves the boundary, so emit it directly without
  // running order inference (which would truncate an unrecognised multi-token family).
  if (forced) {
    const result: SplitResult = {
      given: forced.given,
      family: forced.family,
      orderVerdict: OrderVerdict.GivenFirst,
      nameSource: NameSource.Derived,
    };
    if (forced.prefix !== '') result.prefix = forced.prefix;
    if (commaSuffix !== '') result.suffix = commaSuffix;
    if (opts.locale !== undefined) result.localeUsed = opts.locale;
    return result;
  }

  if (text === '') {
    throw new NameParseError('split() requires a non-empty name');
  }

  const tokens = tokenize(text);
  const { prefix, core, suffix } = stripAffixes(tokens);
  const p = partition(core, opts.locale);

  const result: SplitResult = {
    given: p.given,
    family: p.family,
    orderVerdict: p.orderVerdict,
    nameSource: NameSource.Derived,
  };
  if (p.middle) result.middle = p.middle;
  if (prefix.length > 0) result.prefix = joinRaw(prefix);
  // Suffixes from the bare token stream (stripAffixes) plus any peeled from a comma segment.
  const suffixStr = [suffix.length > 0 ? joinRaw(suffix) : '', commaSuffix].filter((s) => s !== '').join(' ');
  if (suffixStr !== '') result.suffix = suffixStr;
  if (p.other) result.other = p.other;
  if (opts.locale !== undefined) result.localeUsed = opts.locale;

  if (p.orderVerdict === OrderVerdict.Ambiguous) {
    // Two readings: the engine's best-effort partition, and the same tokens with given and
    // family swapped. The swap's direction depends on which way the primary leaned, so the
    // label stays neutral rather than asserting a specific (possibly wrong) order.
    result.candidates = [
      { given: p.given, family: p.family, reason: p.reason },
      { given: p.family, family: p.given, reason: 'alternative reading: given and family swapped' },
    ];
  }
  return result;
}
