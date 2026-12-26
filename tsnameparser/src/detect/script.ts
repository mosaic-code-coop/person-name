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

export function isAllHan(s: string): boolean {
  const chars = [...s];
  return chars.length > 0 && chars.every((ch) => HAN.test(ch));
}

export function isAllHangul(s: string): boolean {
  const chars = [...s];
  return chars.length > 0 && chars.every((ch) => HANGUL.test(ch));
}

/**
 * Segment a space-less Han string into { family, given } using the surname lexicon:
 * longest-matching surname prefix (2 chars before 1) becomes the family, the remainder
 * the given. Returns null when no surname prefix matches, or when the remainder would be
 * empty (a bare surname is not a family-first split — the caller falls back to mononym).
 */
export function segmentHan(token: string): { family: string; given: string } | null {
  const chars = [...token];
  if (chars.length < 2) return null;
  const two = chars.slice(0, 2).join('');
  if (lexicon.han2.has(two) && chars.length > 2) {
    return { family: two, given: chars.slice(2).join('') };
  }
  const one = chars[0] as string;
  if (lexicon.han1.has(one)) {
    return { family: one, given: chars.slice(1).join('') };
  }
  return null;
}

/**
 * Segment a space-less Hangul string. Korean surnames in the lexicon are single
 * syllables; the first syllable becomes the family, the remainder the given. Returns null
 * when the first syllable is not a known surname or the remainder would be empty.
 */
export function segmentHangul(token: string): { family: string; given: string } | null {
  const chars = [...token];
  if (chars.length < 2) return null;
  const one = chars[0] as string;
  if (lexicon.hangul1.has(one)) {
    return { family: one, given: chars.slice(1).join('') };
  }
  return null;
}
