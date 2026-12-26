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

/**
 * Normalise comma forms into a plain "given … family" string so the main pipeline never
 * sees punctuation. Handles "Family, Given" (reordered) and trailing suffix segments
 * ("John Smith, Jr.", "Smith, John, PhD"). Never leaks a comma into the result.
 */
function reorderCommas(normalized: string): string {
  if (!normalized.includes(',')) return normalized;
  const segs = normalized
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s !== '');
  if (segs.length <= 1) return segs[0] ?? '';
  const [main, ...rest] = segs as [string, ...string[]];
  const isAllSuffix = (seg: string): boolean =>
    seg.split(' ').every((w) => lexicon.suffixes.has(foldKey(w)));
  // "Family, Given" → given first; trailing all-suffix segments go to the end. Honorifics
  // that lead the main (family) segment stay at the very front so stripAffixes still sees
  // them ("Dr. Smith, John" → "Dr. John Smith", not "John Dr. Smith").
  const mainTokens = main.split(' ');
  let h = 0;
  while (h < mainTokens.length - 1 && lexicon.honorifics.has(foldKey(mainTokens[h]!))) h++;
  const leadHonorifics = mainTokens.slice(0, h);
  const mainCore = mainTokens.slice(h);
  const givenSegs: string[] = [];
  const suffixSegs: string[] = [];
  for (const seg of rest) (isAllSuffix(seg) ? suffixSegs : givenSegs).push(seg);
  return [...leadHonorifics, ...givenSegs, ...mainCore, ...suffixSegs]
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripAffixes(tokens: Token[]): { prefix: Token[]; core: Token[]; suffix: Token[] } {
  let start = 0;
  let end = tokens.length;
  while (end - start > 1 && lexicon.honorifics.has(tokens[start]!.key)) start++;
  while (end - start > 1 && lexicon.suffixes.has(tokens[end - 1]!.key)) end--;
  return { prefix: tokens.slice(0, start), core: tokens.slice(start, end), suffix: tokens.slice(end) };
}

function singleToken(only: Token): Partition {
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
  const normalized = reorderCommas(normalize(fullName));
  if (normalized === '') {
    throw new NameParseError('split() requires a non-empty name');
  }

  const tokens = tokenize(normalized);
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
  if (suffix.length > 0) result.suffix = joinRaw(suffix);
  if (p.other) result.other = p.other;
  if (opts.locale !== undefined) result.localeUsed = opts.locale;

  if (p.orderVerdict === OrderVerdict.Ambiguous) {
    result.candidates = [
      { given: p.given, family: p.family, reason: p.reason },
      { given: p.family, family: p.given, reason: 'alternative: family-first reading' },
    ];
  }
  return result;
}
