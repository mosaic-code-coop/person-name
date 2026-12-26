import { lexicon } from '../lexicon/index.js';
import { joinRaw, hasNonAscii, type Token } from '../tokenize.js';
import { isNativeSurname, isRomanizedCjkGiven, isTitleCaseLatin } from '../detect/script.js';
import { isCollidingRomanized, VI_COLLIDING } from '../collision.js';
import { OrderVerdict } from '../enums.js';
import type { Partition } from './types.js';

/** A romanised CJK/Korean surname (any of the East-Asian romanised sets). */
function isEastAsianSurname(key: string): boolean {
  return lexicon.eastAsianSurnameRomanized.has(key);
}

/**
 * Romanised East-Asian family-first by orthography: "Bong Joon-ho", "Sun Yat-sen". Two tokens
 * where the SECOND is a hyphenated-syllable romanised given (lowercase second syllable — see
 * isRomanizedCjkGiven) and the first is a plain title-case word → the first token is the
 * family. The hyphenated-given shape is a strong enough signal to resolve even a collision
 * surname (Sun), and it never matches a double-barrelled Western surname ("Connor-Williams",
 * capital after the hyphen).
 */
export function matchRomanizedCjkGiven(tokens: Token[]): Partition | null {
  if (tokens.length !== 2) return null;
  const [family, given] = tokens as [Token, Token];
  if (!isRomanizedCjkGiven(given.raw)) return null;
  if (!isTitleCaseLatin(family.raw) || family.raw.includes('-')) return null;
  return {
    given: given.raw,
    family: family.raw,
    orderVerdict: OrderVerdict.FamilyFirst,
    reason: `romanised East-Asian given "${given.raw}" (hyphenated syllables) → first token "${family.raw}" is the family`,
  };
}

/**
 * Westernised CJK: an adopted Western given name followed by a CJK family name, then the
 * native given name(s). Given-first order, but the family is the SECOND token, not the
 * last. E.g. "David Lim Wei Ming" → given David, family Lim, middle "Wei Ming".
 */
export function matchWesternisedCjk(tokens: Token[]): Partition | null {
  if (tokens.length < 2) return null;
  const first = tokens[0]!;
  const second = tokens[1]!;
  if (!lexicon.givenWestern.has(first.key)) return null;
  if (!lexicon.cjkRomanized.has(second.key)) return null;
  const middle = tokens.length > 2 ? joinRaw(tokens.slice(2)) : undefined;
  return {
    given: first.raw,
    family: second.raw,
    ...(middle ? { middle } : {}),
    orderVerdict: OrderVerdict.GivenFirst,
    reason: `westernised CJK: Western given "${first.raw}" + CJK surname "${second.raw}"`,
  };
}

/**
 * CJK / Japanese / Korean family-first (romanised). Resolved as family-first ONLY when the
 * first token is a known East-Asian surname, the last token is NOT itself any known surname
 * (DESIGN §7), AND the first token is not a collision surname. A collision surname with an
 * unknown partner (e.g. "Tan France") returns a FLAGGED ambiguous partition here; one whose
 * last token is itself a known surname (e.g. "Lee Smith") returns null and falls through to
 * the default-Western given-first reading. Either way it never silently flips.
 */
export function matchCjkFamilyFirst(tokens: Token[]): Partition | null {
  if (tokens.length < 2) return null;
  const first = tokens[0]!;
  const last = tokens[tokens.length - 1]!;
  if (lexicon.givenWestern.has(first.key)) return null;
  if (!isEastAsianSurname(first.key)) return null;
  // Both first and last look like surnames → genuinely ambiguous; let the fallback decide.
  if (lexicon.anySurnameRomanized.has(last.key)) return null;
  // A surname that doubles as a Western name is not, on its own, enough to resolve the order.
  const resolved = !isCollidingRomanized(first.key);
  return {
    given: joinRaw(tokens.slice(1)),
    family: first.raw,
    orderVerdict: resolved ? OrderVerdict.FamilyFirst : OrderVerdict.Ambiguous,
    reason: resolved
      ? `family-first: "${first.raw}" is a distinctive East-Asian surname in first position`
      : `"${first.raw}" is an East-Asian surname that also occurs as a Western name — order not resolved`,
  };
}

/**
 * Vietnamese family-first: family is the first token; a Vietnamese middle marker
 * (Văn/Thị, and the unaccented Van/Thi) after it is the middle; the remainder is the given.
 *
 * Resolved when the surname is a distinctive Vietnamese surname (Nguyen, Pham, Tran, …) —
 * even unaccented — OR carries Vietnamese diacritics OR a middle marker is present. The short
 * ASCII forms in VI_COLLIDING (collision.ts) are held back unless they carry diacritics or a
 * middle marker is present ("Le Van Thanh"). A Vietnamese context here also pre-empts the
 * Dutch-particle reading of "van" downstream.
 */
export function matchVietnamese(tokens: Token[]): Partition | null {
  if (tokens.length < 2) return null;
  const first = tokens[0]!;
  if (!lexicon.viSurnames.has(first.key)) return null;
  const last = tokens[tokens.length - 1]!;
  // A known surname in last position means this is more plausibly a Western reading.
  if (lexicon.anySurnameRomanized.has(last.key)) return null;
  const rest = tokens.slice(1);
  const hasMarker = rest.length >= 2 && lexicon.viMiddleMarkers.has(rest[0]!.key);
  const distinctive = hasNonAscii(first.raw) || !VI_COLLIDING.has(first.key);
  if (!distinctive && !hasMarker) return null;
  if (hasMarker) {
    return {
      given: joinRaw(rest.slice(1)),
      family: first.raw,
      middle: rest[0]!.raw,
      orderVerdict: OrderVerdict.FamilyFirst,
      reason: `Vietnamese family-first with middle marker "${rest[0]!.raw}"`,
    };
  }
  return {
    given: joinRaw(rest),
    family: first.raw,
    orderVerdict: OrderVerdict.FamilyFirst,
    reason: 'Vietnamese family-first',
  };
}

/**
 * Native-script (spaced) CJK / Korean: the first token is a Han or Hangul surname written
 * in native script, e.g. "王 小明" or "박 지성". Family-first; the family is the first
 * token and the rest is the given.
 */
export function matchNativeScript(tokens: Token[]): Partition | null {
  if (tokens.length < 2) return null;
  const first = tokens[0]!;
  // The first token must itself be a known native-script surname (not just start with one).
  if (!isNativeSurname(first.raw)) return null;
  return {
    given: joinRaw(tokens.slice(1)),
    family: first.raw,
    orderVerdict: OrderVerdict.FamilyFirst,
    reason: `native-script family-first: "${first.raw}" is a known surname`,
  };
}
