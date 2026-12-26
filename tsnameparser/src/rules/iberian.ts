import { lexicon } from '../lexicon/index';
import { joinRaw, type Token } from '../tokenize';
import { OrderVerdict } from '../enums';
import type { Partition } from './types';

/**
 * Surname particle (Iberian de/da/dos, Dutch van der, …) that is not the first token
 * starts the family: everything from the particle onward is the surname, binding the
 * particle to it.
 */
export function matchSurnameParticle(tokens: Token[]): Partition | null {
  const i = tokens.findIndex((t, idx) => idx > 0 && lexicon.surnameParticles.has(t.key));
  if (i <= 0) return null;
  return {
    given: joinRaw(tokens.slice(0, i)),
    family: joinRaw(tokens.slice(i)),
    orderVerdict: OrderVerdict.GivenFirst,
    reason: `surname particle "${tokens[i]!.raw}" binds to the family name`,
  };
}

/**
 * Iberian two-surname (paternal + maternal): when the last two tokens are both known
 * Iberian surnames, keep both as the family and treat the rest as the given.
 */
export function matchTwoSurname(tokens: Token[]): Partition | null {
  if (tokens.length < 3) return null;
  const last = tokens[tokens.length - 1]!;
  const penult = tokens[tokens.length - 2]!;
  if (!lexicon.iberianSurnames.has(last.key) || !lexicon.iberianSurnames.has(penult.key)) {
    return null;
  }
  return {
    given: joinRaw(tokens.slice(0, tokens.length - 2)),
    family: joinRaw([penult, last]),
    orderVerdict: OrderVerdict.GivenFirst,
    reason: 'two Iberian surnames (paternal + maternal)',
  };
}
