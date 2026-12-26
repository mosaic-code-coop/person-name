/**
 * Script detection + space-less Han segmentation — the gap the benchmark shows every
 * off-the-shelf splitter scoring 0% on. Script is evidence for order; it does not assert
 * ethnicity.
 */
import { lexicon } from '../lexicon/index';

const HAN = /\p{Script=Han}/u;

export function isAllHan(s: string): boolean {
  return [...s].every((ch) => HAN.test(ch));
}

/**
 * Segment a space-less Han string into { family, given } using the surname lexicon:
 * longest-matching surname prefix (2 chars before 1) becomes the family, the remainder
 * the given. Returns null when no surname prefix matches (caller flags ambiguous).
 */
export function segmentHan(token: string): { family: string; given: string } | null {
  const chars = [...token];
  if (chars.length < 2) return null;
  const two = chars.slice(0, 2).join('');
  if (lexicon.han2.has(two)) {
    return { family: two, given: chars.slice(2).join('') };
  }
  const one = chars[0] as string;
  if (lexicon.han1.has(one)) {
    return { family: one, given: chars.slice(1).join('') };
  }
  return null;
}
