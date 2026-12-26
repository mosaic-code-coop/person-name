import { lexicon } from '../lexicon/index.js';
import { joinRaw, hasNonAscii, type Token } from '../tokenize.js';
import { isAllHan, isAllHangul } from '../detect/script.js';
import { OrderVerdict } from '../enums.js';
import type { Partition } from './types.js';

/** A romanised CJK/Korean surname (any of the East-Asian romanised sets). */
function isEastAsianSurname(key: string): boolean {
  return lexicon.eastAsianSurnameRomanized.has(key);
}

/**
 * Romanised East-Asian surnames that commonly double as a Western given/surname. For these,
 * a lone first-token match is NOT enough to RESOLVE family-first order (that would silently
 * flip a Western name like "Lee Harvey"/"Tan Mortensen"/"Ng Fournier" whose trailing token
 * is merely absent from the lexicon). They yield a FLAGGED ambiguous best-effort instead,
 * while distinctive surnames (Xi, Mao, Yao, Lim, Yamada) still resolve.
 */
const COLLIDING_ROMANIZED: ReadonlySet<string> = new Set([
  'lee', 'tan', 'ng', 'chan', 'sun', 'kim', 'park', 'li', 'ong',
]);

function collides(key: string): boolean {
  return COLLIDING_ROMANIZED.has(key) || lexicon.westernSurnames.has(key);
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
 * first token is a known East-Asian surname AND the last token is NOT itself any known
 * surname (DESIGN §7.4). A Western given colliding with a romanised CJK surname (e.g.
 * "Lee Smith", "Tan France") therefore falls through rather than silently flipping — the
 * default-Western rule then reads it given-first or flags it ambiguous.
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
  const resolved = !collides(first.key);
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
 * (Văn/Thị) after it is the middle; the remainder is the given. Resolved ONLY when the
 * surname carries Vietnamese diacritics OR a middle marker is present — the bare-ASCII
 * forms (le/do/ho) collide too often with Western names to resolve silently.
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
  if (!hasNonAscii(first.raw) && !hasMarker) return null;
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
  const isHanSurname = isAllHan(first.raw) && (lexicon.han1.has(first.raw) || lexicon.han2.has(first.raw));
  const isHangulSurname = isAllHangul(first.raw) && lexicon.hangul1.has(first.raw);
  if (!isHanSurname && !isHangulSurname) return null;
  return {
    given: joinRaw(tokens.slice(1)),
    family: first.raw,
    orderVerdict: OrderVerdict.FamilyFirst,
    reason: `native-script family-first: "${first.raw}" is a known surname`,
  };
}
