import { lexicon } from '../lexicon/index.js';
import { joinRaw, type Token } from '../tokenize.js';
import { OrderVerdict } from '../enums.js';
import type { Partition } from './types.js';

/**
 * Patronymic cultures (Malay bin/binti, Arabic ibn/بن, Tamil/Indian a/l, s/o …): the
 * marker and what follows is a parentage reference, NOT an inherited family name. So
 * family is null; the patronymic material is kept losslessly in `other`.
 */
export function matchPatronymic(tokens: Token[]): Partition | null {
  const i = tokens.findIndex((t) => lexicon.patronymicMarkers.has(t.key));
  if (i <= 0) return null; // marker must follow at least one given token
  const given = joinRaw(tokens.slice(0, i));
  const other = joinRaw(tokens.slice(i));
  return {
    given,
    family: null,
    other,
    orderVerdict: OrderVerdict.GivenFirst,
    reason: `patronymic marker "${tokens[i]!.raw}" — no inherited family name`,
  };
}
