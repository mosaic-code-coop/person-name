import { lexicon } from '../lexicon/index';
import { joinRaw, type Token } from '../tokenize';
import { OrderVerdict } from '../enums';
import type { Partition } from './types';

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
 * CJK / Japanese family-first: the first token is a known romanised surname (and not a
 * Western given name), so it is the family and the rest is the given.
 */
export function matchCjkFamilyFirst(tokens: Token[]): Partition | null {
  if (tokens.length < 2) return null;
  const first = tokens[0]!;
  if (lexicon.givenWestern.has(first.key)) return null;
  if (!lexicon.cjkRomanized.has(first.key) && !lexicon.jaRomaji.has(first.key)) return null;
  return {
    given: joinRaw(tokens.slice(1)),
    family: first.raw,
    orderVerdict: OrderVerdict.FamilyFirst,
    reason: `family-first: "${first.raw}" is a known CJK/Japanese surname in first position`,
  };
}

/**
 * Vietnamese family-first: family is the first token; a Vietnamese middle marker
 * (Văn/Thị) after it is the middle; the remainder is the given.
 */
export function matchVietnamese(tokens: Token[]): Partition | null {
  if (tokens.length < 2) return null;
  const first = tokens[0]!;
  if (!lexicon.viSurnames.has(first.key)) return null;
  const rest = tokens.slice(1);
  if (rest.length >= 2 && lexicon.viMiddleMarkers.has(rest[0]!.key)) {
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
