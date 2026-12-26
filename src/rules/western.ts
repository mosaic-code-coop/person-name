import { lexicon } from '../lexicon/index.js';
import { isInitial, joinRaw, type Token } from '../tokenize.js';
import { isTitleCaseLatin } from '../detect/script.js';
import { OrderVerdict } from '../enums.js';
import type { Partition } from './types.js';

/** Latin-script Arabic nisba surname: "Al-Sayed", "al-Farisi" (hyphenated al-/el- prefix). */
function isLatinNisba(raw: string): boolean {
  return /^(al|el)-\p{L}/iu.test(raw);
}

/**
 * Positional fallback: last token is the family, the rest is the given (+ middle). Used when
 * no culture-specific rule fired. Resolved as `given_first` when the family token is a known
 * surname, a Latin Arabic nisba, OR the name is a plain standard-capitalised Latin given +
 * family (the common Western shape — `Maria Sharapova`, `Leonardo DiCaprio`, `Conan O'Brien`):
 * no family-first signal reached here, so a plainly-capitalised Latin name is given-first, not
 * flagged. Otherwise `ambiguous` — a best-effort guess, never an unflagged silent default.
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

  const nisba = isLatinNisba(last.raw);
  const givenTok = head[0];
  // Plain Latin given + family: 2–3 tokens, the family a title-case Latin word AND the first
  // token a title-case Latin word (a real given, not a bare initial). Reaching here already
  // means no CJK/VN/particle/two-surname/native signal fired. The token cap and the real-given
  // requirement hold back 4+-token double-surname forms and initials-only heads, which stay
  // ambiguous rather than risking a wrong resolve.
  const plainGivenFirst =
    tokens.length >= 2 &&
    tokens.length <= 3 &&
    givenTok !== undefined &&
    isTitleCaseLatin(last.raw) &&
    isTitleCaseLatin(givenTok.raw);
  const knownSurname = lexicon.anySurnameRomanized.has(last.key);
  const resolved = nisba || knownSurname || plainGivenFirst;
  return {
    given: given === '' ? null : given,
    family: last.raw,
    ...(middle ? { middle } : {}),
    orderVerdict: resolved ? OrderVerdict.GivenFirst : OrderVerdict.Ambiguous,
    reason: nisba
      ? `last token "${last.raw}" is an Arabic nisba surname`
      : knownSurname
        ? `last token "${last.raw}" is a known surname`
        : plainGivenFirst
          ? `plain Latin given + family (standard capitalisation) — assumed given-first`
          : `positional fallback: assumed given-first, family = last token "${last.raw}" (unverified)`,
  };
}
