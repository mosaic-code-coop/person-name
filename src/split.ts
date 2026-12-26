import { normalize, foldKey } from './normalize.js';
import { tokenize, joinRaw, type Token } from './tokenize.js';
import { lexicon } from './lexicon/index.js';
import { isAllHan, isAllHangul, segmentHan, segmentHangul } from './detect/script.js';
import { isFamilyFirstLocale } from './locale.js';
import { NameSource, OrderVerdict } from './enums.js';
import { NameParseError, type SplitOptions, type SplitResult } from './types.js';
import type { Partition } from './rules/types.js';
import { matchPatronymic } from './rules/patronymic.js';
import { matchTheophoricGiven, matchArabicNisba } from './rules/arabic.js';
import {
  matchCompoundGiven,
  matchSurnameParticle,
  matchTwoSurname,
  matchIberianConjunction,
} from './rules/iberian.js';
import {
  matchWesternisedCjk,
  matchCjkFamilyFirst,
  matchRomanizedCjkGiven,
  matchVietnamese,
  matchNativeScript,
} from './rules/cjk.js';
import { defaultWestern } from './rules/western.js';
import { matchHungarianFamilyFirst } from './rules/hungarian.js';

/** A comma segment's words are all peelable here: generational suffixes OR (comma-only) credentials. */
function isAllCommaSuffix(seg: string): boolean {
  return seg.split(' ').every((w) => {
    const k = foldKey(w);
    return lexicon.suffixes.has(k) || lexicon.credentials.has(k);
  });
}

/** A parsed comma form (see reorderCommas). */
interface CommaForm {
  /** Reordered name to feed the main pipeline (empty when `forced` carries the whole split). */
  text: string;
  /** Suffix/credential tokens peeled from comma segments, appended to the result's suffix. */
  commaSuffix: string;
  /** Unrecognised trailing comma segment(s) → the result's `other`, never the given name. */
  other: string;
  /** When `other` is set: flag the result ambiguous (the trailing segment wasn't a given). */
  forceAmbiguous: boolean;
  /** A resolved "Family, Given" split carried straight through, bypassing order inference. */
  forced: { given: string; family: string; prefix: string } | null;
}

const collapseSpaces = (xs: string[]): string => xs.join(' ').replace(/\s+/g, ' ').trim();

/** True when a token's first character is a lowercase letter (e.g. the particle "van", not "Van"). */
function startsLowercase(raw: string): boolean {
  const c = raw[0] ?? '';
  return c !== c.toUpperCase() && c === c.toLowerCase();
}

/**
 * Does the pre-comma segment look like a FAMILY (so the post-comma segment is the given)?
 * True for a single token, a segment containing a surname particle (`van der Berg`, `da
 * Silva`), or one whose every token is a known surname (`García Márquez`). False for a
 * segment that already reads as a full given + family (`Jane Doe`, `Rossi Bianchi`) — there
 * the trailing comma segment is an appendage (org/other), not a given name.
 */
function mainLooksFamilyOnly(coreTokens: string[]): boolean {
  if (coreTokens.length === 0) return false;
  if (coreTokens.length === 1) return true;
  const keys = coreTokens.map(foldKey);
  if (keys.some((k) => lexicon.surnameParticles.has(k))) return true;
  return keys.every((k) => lexicon.anySurnameRomanized.has(k));
}

/**
 * Normalise comma forms. After peeling leading honorifics (→ prefix) and trailing
 * suffix/credential segments (→ `commaSuffix`, comma-context only, so a bare `Léon Mba` keeps
 * Mba), with a single remaining segment after the comma:
 *  - pre-comma looks like a family (`Smith`, `van der Berg`, `García Márquez`) → RESOLVED
 *    `forced` "Family, Given": whole pre-comma = family, post-comma = given.
 *  - pre-comma already reads as a full name (`Jane Doe, Acme`) → the trailing segment is NOT
 *    a given: it goes to `other`, the main segment is parsed for given/family, flagged ambiguous.
 * Suffix-only (`John Smith, Jr.`) or degenerate multi-segment forms reorder into `text`.
 * Never leaks a comma into the result.
 */
function reorderCommas(normalized: string): CommaForm {
  const base = { text: '', commaSuffix: '', other: '', forceAmbiguous: false, forced: null };
  if (!normalized.includes(',')) return { ...base, text: normalized };
  const segs = normalized
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s !== '');
  if (segs.length <= 1) return { ...base, text: segs[0] ?? '' };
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

  // Exactly one non-suffix segment after the comma AND a family-looking pre-comma:
  // a true "Family, Given" — the comma resolves the boundary, carry it through verbatim.
  if (nonSuffixSegs.length === 1 && mainLooksFamilyOnly(mainCore)) {
    return {
      ...base,
      commaSuffix,
      forced: {
        given: nonSuffixSegs[0]!,
        family: collapseSpaces(mainCore),
        prefix: collapseSpaces(leadHonorifics),
      },
    };
  }
  // Unrecognised trailing segment(s): parse the main segment for given/family and keep the
  // trailing material in `other`, flagged ambiguous — never promote it to the given name.
  if (nonSuffixSegs.length >= 1) {
    return {
      ...base,
      text: collapseSpaces([...leadHonorifics, ...mainCore]),
      commaSuffix,
      other: collapseSpaces(nonSuffixSegs),
      forceAmbiguous: true,
    };
  }
  // Suffix-only comma ("John Smith, Jr."): the pre-comma is the whole name.
  return { ...base, text: collapseSpaces([...leadHonorifics, ...mainCore]), commaSuffix };
}

/** A valid Roman-numeral body (ii, iii, iv, vi … xiv …), case-folded. */
const ROMAN_NUMERAL = /^m{0,3}(cm|cd|d?c{0,3})(xc|xl|l?x{0,3})(ix|iv|v?i{0,3})$/;

/**
 * A trailing regnal/generational ordinal: a short (ii/iii/iv/v) suffix already in the lexicon,
 * OR a longer Roman numeral written in uppercase ("VIII", "XIV"). The uppercase + length≥2 gate
 * keeps it off single-letter initials ("Harry S") and lowercase words that happen to be valid
 * numerals.
 */
function isTrailingOrdinal(t: Token): boolean {
  if (lexicon.suffixes.has(t.key)) return true;
  return /^[IVXLCDM]{2,}$/.test(t.raw) && ROMAN_NUMERAL.test(t.key);
}

function stripAffixes(tokens: Token[]): { prefix: Token[]; core: Token[]; suffix: Token[] } {
  let start = 0;
  let end = tokens.length;
  while (end - start > 1 && lexicon.honorifics.has(tokens[start]!.key)) start++;
  while (end - start > 1 && isTrailingOrdinal(tokens[end - 1]!)) end--;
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

  // Parentage markers, theophoric compound givens, and native-script order are unambiguous
  // regardless of locale.
  const pat = matchPatronymic(core);
  if (pat) return pat;
  const theo = matchTheophoricGiven(core);
  if (theo) return theo;
  const nisba = matchArabicNisba(core);
  if (nisba) return nisba;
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
    // Locale asserts given-first/Western: never apply a CJK/Vietnamese family-first flip. Keep
    // a LOWERCASE nobiliary particle attached to the surname ("Juan de la Cruz"), but a
    // CAPITALISED mid token ("Van" in "Nguyen Van An") is a given/middle name under an explicit
    // given-first locale, not a Dutch particle — don't let the particle rule flip it.
    const cg = matchCompoundGiven(core);
    if (cg) return cg;
    const pIdx = core.findIndex((t) => lexicon.surnameParticles.has(t.key));
    if (pIdx >= 0 && startsLowercase(core[pIdx]!.raw)) {
      const sp = matchSurnameParticle(core);
      if (sp) return sp;
    }
    const ts = matchTwoSurname(core);
    if (ts) return ts;
    const dw = defaultWestern(core);
    // The explicit given-first locale resolves the order the fallback left ambiguous.
    return { ...dw, orderVerdict: OrderVerdict.GivenFirst, reason: `${dw.reason}; locale "${locale}" asserts given-first` };
  }

  // No locale hint: lexicon-driven rule stack.
  const rules: Array<Partition | null> = [
    matchCompoundGiven(core),
    matchWesternisedCjk(core),
    matchVietnamese(core),
    matchCjkFamilyFirst(core),
    matchRomanizedCjkGiven(core),
    matchSurnameParticle(core),
    matchTwoSurname(core),
    matchIberianConjunction(core),
    matchHungarianFamilyFirst(core),
  ];
  for (const r of rules) {
    if (r) return r;
  }
  return defaultWestern(core);
}

/**
 * Pull quoted ("The Rock") or parenthetical (Bill) nicknames out of the name string. A nickname
 * is neither a given, a middle, nor a family name, so it must not land in `middle`; the
 * extracted text (brackets and all, losslessly) goes to the result's `other`. Apostrophes are
 * left untouched so O'Brien / D'Angelo are unaffected.
 */
const NICKNAME_SEGMENT = /"[^"]*"|\u201c[^\u201d]*\u201d|\([^)]*\)/g;
function extractNicknames(s: string): { text: string; nickname: string } {
  const found: string[] = [];
  const text = s
    .replace(NICKNAME_SEGMENT, (m) => {
      found.push(m);
      return ' ';
    })
    .replace(/\s+/g, ' ')
    .trim();
  return { text, nickname: found.join(' ') };
}

export function split(fullName: string, opts: SplitOptions = {}): SplitResult {
  if (typeof fullName !== 'string') {
    throw new NameParseError('split() requires a string');
  }
  const { text: deNicked, nickname } = extractNicknames(normalize(fullName));
  const { text, commaSuffix, other, forceAmbiguous, forced } = reorderCommas(deNicked);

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
    if (nickname !== '') result.other = nickname;
    if (opts.locale !== undefined) result.localeUsed = opts.locale;
    return result;
  }

  if (text === '') {
    throw new NameParseError('split() requires a non-empty name');
  }

  const tokens = tokenize(text);
  const { prefix, core, suffix } = stripAffixes(tokens);
  const p = partition(core, opts.locale);

  // Never emit a confident (given_first/family_first) verdict with a null given — an empty
  // given silently breaks outbound sync, so such a split is always flagged ambiguous. An
  // unrecognised trailing comma segment (`other`) also forces ambiguity.
  const verdict =
    (p.given === null || forceAmbiguous) && p.orderVerdict !== OrderVerdict.Ambiguous
      ? OrderVerdict.Ambiguous
      : p.orderVerdict;

  const result: SplitResult = {
    given: p.given,
    family: p.family,
    orderVerdict: verdict,
    nameSource: NameSource.Derived,
  };
  if (p.middle) result.middle = p.middle;
  if (prefix.length > 0) result.prefix = joinRaw(prefix);
  // Suffixes from the bare token stream (stripAffixes) plus any peeled from a comma segment.
  const suffixStr = [suffix.length > 0 ? joinRaw(suffix) : '', commaSuffix].filter((s) => s !== '').join(' ');
  if (suffixStr !== '') result.suffix = suffixStr;
  // `other` from a partition rule, plus any unrecognised trailing comma segment.
  const otherStr = [p.other ?? '', other, nickname].filter((s) => s !== '').join(' ');
  if (otherStr !== '') result.other = otherStr;
  if (opts.locale !== undefined) result.localeUsed = opts.locale;

  if (verdict === OrderVerdict.Ambiguous) {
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
