import { lexicon } from '../lexicon/index.js';
import { type Token } from '../tokenize.js';
import { OrderVerdict } from '../enums.js';
import type { Partition } from './types.js';

/**
 * Markerless Hungarian family-first: Hungarian is natively family-first ("Nagy László" → family
 * "Nagy"), but a romanised name carries no locale. When a DISTINCTIVE Hungarian surname (the
 * collision-excluded lexicon) LEADS a two-token Latin name, that leading token is the family and
 * the trailing token is the given — the same lexical mechanism used for romanised CJK surnames.
 *
 * Scope is deliberately narrow (partial, best-effort coverage, not a culture database):
 *  - exactly two tokens (avoids disturbing middle names / longer forms);
 *  - the leading token is a distinctive HU surname; the trailing token is NOT (if both are
 *    surnames the order is undetermined → left to the fallback rather than guessed).
 * A HU surname in TRAILING position ("László Nagy") already resolves given-first by default, so
 * no rule is needed there. `locale:'hu'` stays the fully-reliable path.
 */
export function matchHungarianFamilyFirst(tokens: Token[]): Partition | null {
  if (tokens.length !== 2) return null;
  const [first, last] = tokens as [Token, Token];
  if (!lexicon.hungarianSurnames.has(first.key)) return null;
  if (lexicon.hungarianSurnames.has(last.key)) return null;
  return {
    given: last.raw,
    family: first.raw,
    orderVerdict: OrderVerdict.FamilyFirst,
    reason: `distinctive Hungarian surname "${first.raw}" leads → family-first`,
  };
}
