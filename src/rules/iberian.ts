import { lexicon } from '../lexicon/index.js';
import { joinRaw, type Token } from '../tokenize.js';
import { OrderVerdict } from '../enums.js';
import type { Partition } from './types.js';

/**
 * Particles that may begin a surname with no preceding given name, PROVIDED at least two
 * tokens follow ("de la Cruz", "van der Berg"). A leading particle with a single following
 * token ("van Gogh", "Van Morrison") is not bound here — see matchSurnameParticle. The
 * ambiguous single-letter-ish particles (le/la) are excluded because they collide with
 * Western given names in leading position; they still bind when they follow a given name.
 */
const LEADING_BIND_PARTICLES: ReadonlySet<string> = new Set([
  'van', 'von', 'de', 'da', 'do', 'dos', 'das', 'del', 'della', 'di', 'du', 'der', 'den', 'ter',
]);

/**
 * Conventional multi-token given name: the leading tokens match a known compound given
 * ("José Luis", "María del Carmen", "Maria do Carmo"). Binding them as one given is what lets a
 * 4-token "Given Given Surname Surname" ("José Luis Rodríguez Zapatero") split correctly, and
 * keeps a devotional compound ("Maria do Carmo Fernandes") off the surname-particle path. The
 * matched run is the given; the remaining tokens are the family (null when none). Longest match
 * wins; lexicon-gated, so unknown leading pairs are untouched.
 */
export function matchCompoundGiven(tokens: Token[]): Partition | null {
  const max = Math.min(3, tokens.length);
  for (let k = max; k >= 2; k--) {
    const key = tokens
      .slice(0, k)
      .map((t) => t.key)
      .join(' ');
    if (!lexicon.compoundGiven.has(key)) continue;
    const given = joinRaw(tokens.slice(0, k));
    const rest = tokens.slice(k);
    return {
      given,
      family: rest.length > 0 ? joinRaw(rest) : null,
      orderVerdict: OrderVerdict.GivenFirst,
      reason: `compound given name "${given}"`,
    };
  }
  return null;
}

/**
 * Surname particle (Iberian de/da/dos, Dutch van der, …). Everything from the first
 * particle to the end of the string is the family, binding the particle(s) to the surname
 * that follows — even when that surname is not in the lexicon. Tokens before the particle
 * are the given name. A leading particle (no given before it) binds only for the unambiguous
 * set above AND only with 2+ following tokens; a leading particle + single token falls through
 * to the fallback (keeps a populated given), and a givenless leading bind is flagged ambiguous.
 */
export function matchSurnameParticle(tokens: Token[]): Partition | null {
  const i = tokens.findIndex((t) => lexicon.surnameParticles.has(t.key));
  if (i < 0) return null;
  // Need at least one non-particle token after the first particle (the actual surname).
  const tail = tokens.slice(i);
  if (!tail.some((t) => !lexicon.surnameParticles.has(t.key))) return null;
  if (i === 0) {
    if (!LEADING_BIND_PARTICLES.has(tokens[0]!.key)) return null;
    // A leading particle with only ONE following token ("van Gogh", "Van Morrison",
    // "de Souza", "von Trapp") is more likely a given + surname than a givenless nobiliary
    // surname — binding it would null the given (a confident-broken, never-bail violation).
    // Let the fallback read it with a populated given (flagged ambiguous for unknown surnames).
    if (tokens.length < 3) return null;
  }
  // A particle-bound family of 3+ tokens whose LAST token is itself a known standalone
  // Iberian surname is ambiguous between a compound surname ("de Cervantes Saavedra") and a
  // devotional given + surname ("do Carmo" + "Fernandes"); string alone cannot tell them
  // apart, so flag rather than silently resolve.
  const last = tail[tail.length - 1]!;
  const ambiguousCompound = tail.length >= 3 && lexicon.iberianSurnames.has(last.key);
  // A leading particle (i===0) leaves `given` null; a confident given_first/family_first
  // verdict with a null given is self-contradictory, so such a bind is always ambiguous.
  const givenNull = i === 0;
  // Pre-particle tokens are the given. A long run (3+) is a given + middle name(s) — first
  // token is the given, the rest the middle ("Luiz Inácio Lula da Silva"); a short run (1–2)
  // stays wholly in `given` ("Cristiano Ronaldo dos Santos Aveiro").
  const headTokens = tokens.slice(0, i);
  let given: string | null = null;
  let middle: string | undefined;
  if (!givenNull) {
    if (headTokens.length >= 3) {
      given = headTokens[0]!.raw;
      middle = joinRaw(headTokens.slice(1));
    } else {
      given = joinRaw(headTokens);
    }
  }
  return {
    given,
    family: joinRaw(tail),
    ...(middle ? { middle } : {}),
    orderVerdict: ambiguousCompound || givenNull ? OrderVerdict.Ambiguous : OrderVerdict.GivenFirst,
    reason: ambiguousCompound
      ? `surname particle "${tokens[i]!.raw}" binds forward, but "${last.raw}" is also a standalone surname — split not resolved`
      : givenNull
        ? `surname particle "${tokens[0]!.raw}" binds a givenless surname — order not resolved`
        : `surname particle "${tokens[i]!.raw}" binds to the family name`,
  };
}

/**
 * Iberian conjunction surname: a lowercase "y"/"e"/"i" (Spanish/Catalan) joining two surnames,
 * e.g. "José Ortega y Gasset" → given "José", family "Ortega y Gasset". The token just before
 * the conjunction starts the compound family; everything before that is the given.
 *
 * The conjunction must sit at index ≥ 2 (and not be the final token): index ≥ 2 leaves room for
 * at least one given token (index 0) plus the first surname token (index ci-1), so a given-less
 * "Ortega y Gasset" is skipped rather than producing an empty given.
 */
export function matchIberianConjunction(tokens: Token[]): Partition | null {
  const ci = tokens.findIndex(
    (t, k) =>
      k >= 2 &&
      k < tokens.length - 1 &&
      (t.key === 'y' || t.key === 'e' || t.key === 'i') &&
      t.raw === t.key // a lowercase conjunction, not an uppercase regnal "I"/"Y"
  );
  if (ci < 0) return null;
  return {
    given: joinRaw(tokens.slice(0, ci - 1)),
    family: joinRaw(tokens.slice(ci - 1)),
    orderVerdict: OrderVerdict.GivenFirst,
    reason: `Iberian conjunction "${tokens[ci]!.raw}" joins a compound surname`,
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
