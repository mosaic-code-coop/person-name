import { lexicon } from '../lexicon/index';
import { isInitial, joinRaw, type Token } from '../tokenize';
import { OrderVerdict } from '../enums';
import type { Partition } from './types';

/**
 * Positional fallback: last token is the family, the rest is the given (+ middle). Used
 * when no culture-specific rule fired. The verdict is `given_first` only when the family
 * token is a known surname; otherwise `ambiguous` — a best-effort guess, never an
 * unflagged silent Western default.
 */
export function defaultWestern(tokens: Token[]): Partition {
  const last = tokens[tokens.length - 1]!;
  const head = tokens.slice(0, tokens.length - 1);

  let given: string;
  let middle: string | undefined;

  if (head.length > 0 && isInitial(head[0]!.raw)) {
    // Leading run of initials ("W. A.") groups into the given; no middle.
    given = joinRaw(head);
  } else {
    given = head.length > 0 ? head[0]!.raw : '';
    const mid = head.slice(1);
    middle = mid.length > 0 ? joinRaw(mid) : undefined;
  }

  const resolved = lexicon.anySurnameRomanized.has(last.key);
  return {
    given: given === '' ? null : given,
    family: last.raw,
    ...(middle ? { middle } : {}),
    orderVerdict: resolved ? OrderVerdict.GivenFirst : OrderVerdict.Ambiguous,
    reason: resolved
      ? `last token "${last.raw}" is a known surname`
      : `positional fallback: assumed given-first, family = last token "${last.raw}" (unverified)`,
  };
}
