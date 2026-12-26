/**
 * Script detection + space-less segmentation for Han and Hangul — the gap the benchmark
 * shows every off-the-shelf splitter scoring 0% on. Script is evidence for order; it does
 * not assert ethnicity.
 */
import { lexicon } from '../lexicon/index.js';

const HAN = /\p{Script=Han}/u;
const HANGUL = /\p{Script=Hangul}/u;

/** True if a single character is Han script. */
export function isHanChar(ch: string | undefined): boolean {
  return ch !== undefined && HAN.test(ch);
}

/** True if a single character is Hangul script. */
export function isHangulChar(ch: string | undefined): boolean {
  return ch !== undefined && HANGUL.test(ch);
}

/** True if adjacent characters of this script are written with no separating space (CJK/Hangul names). */
export function isSpacelessScriptChar(ch: string | undefined): boolean {
  return isHanChar(ch) || isHangulChar(ch);
}

export function isAllHan(s: string): boolean {
  const chars = [...s];
  return chars.length > 0 && chars.every((ch) => HAN.test(ch));
}

export function isAllHangul(s: string): boolean {
  const chars = [...s];
  return chars.length > 0 && chars.every((ch) => HANGUL.test(ch));
}

/**
 * Segment a space-less native-script string: the longest-matching surname prefix (a
 * two-char compound before a single char) becomes the family, the remainder the given.
 * Returns null when no surname prefix matches, or when the remainder would be empty (a bare
 * surname is not a family-first split — the caller falls back to a mononym/ambiguous result).
 */
function segmentSpaceless(
  token: string,
  twoChar: ReadonlySet<string>,
  oneChar: ReadonlySet<string>
): { family: string; given: string } | null {
  const chars = [...token];
  if (chars.length < 2) return null;
  const two = chars.slice(0, 2).join('');
  if (twoChar.has(two) && chars.length > 2) {
    return { family: two, given: chars.slice(2).join('') };
  }
  const one = chars[0] as string;
  if (oneChar.has(one)) {
    return { family: one, given: chars.slice(1).join('') };
  }
  return null;
}

/** Segment a space-less Han string (zh compound surnames before single-char surnames). */
export function segmentHan(token: string): { family: string; given: string } | null {
  return segmentSpaceless(token, lexicon.han2, lexicon.han1);
}

/** Segment a space-less Hangul string (two-syllable compound surnames 남궁/선우 before single). */
export function segmentHangul(token: string): { family: string; given: string } | null {
  return segmentSpaceless(token, lexicon.hangul2, lexicon.hangul1);
}

/**
 * A single word in Latin script with standard name capitalisation: an initial capital then at
 * least one lowercase letter, allowing internal hyphen/apostrophe/period and an internal
 * capital. Matches "Smith", "Zeta-Jones", "O'Brien", "DiCaprio", "McDonald"; rejects ALL-CAPS
 * ("SMITH"), a single letter ("X"), initials ("J."), and non-Latin scripts (Толстой, 王). The
 * orthographic signal that a token is an ordinary Western name word.
 */
export function isTitleCaseLatin(raw: string): boolean {
  return (
    /^\p{Lu}[\p{L}'\u2019.\-]*$/u.test(raw) &&
    /\p{Ll}/u.test(raw) &&
    /^[\p{Script=Latin}'\u2019.\-]+$/u.test(raw)
  );
}

/**
 * A romanised East-Asian given name written as hyphenated syllables with a LOWERCASE second
 * syllable: "Joon-ho", "Yat-sen", "Jong-un". Distinguished from a double-barrelled Western
 * surname ("Connor-Williams", capital after the hyphen), which is NOT a match.
 */
export function isRomanizedCjkGiven(raw: string): boolean {
  return /^\p{Lu}\p{Ll}*-\p{Ll}/u.test(raw);
}

/**
 * Is the WHOLE native-script string itself a known surname — a single-character surname
 * (han1/hangul1) or a registered compound (han2/hangul2)? Distinct from segmentHan/Hangul,
 * which peel a surname PREFIX off a longer name; this requires the entire string to be the
 * surname (so "조던", Jordan, which merely starts with the surname 조, is not a match).
 */
export function isNativeSurname(s: string): boolean {
  if (isAllHan(s)) return lexicon.han1.has(s) || lexicon.han2.has(s);
  if (isAllHangul(s)) return lexicon.hangul1.has(s) || lexicon.hangul2.has(s);
  return false;
}
