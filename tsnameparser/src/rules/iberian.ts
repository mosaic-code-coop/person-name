import { lexicon } from '../lexicon/index.js';
import { joinRaw, type Token } from '../tokenize.js';
import { OrderVerdict } from '../enums.js';
import type { Partition } from './types.js';

/**
 * Particles that may begin a surname with no preceding given name ("van Gogh",
 * "de la Cruz"). The ambiguous single-letter-ish particles (le/la) are excluded here
 * because they collide with Western given names in leading position; they still bind when
 * they follow a given name.
 */
const LEADING_BIND_PARTICLES: ReadonlySet<string> = new Set([
  'van', 'von', 'de', 'da', 'do', 'dos', 'das', 'del', 'della', 'di', 'du', 'der', 'den', 'ter',
]);

/**
 * Surname particle (Iberian de/da/dos, Dutch van der, …). Everything from the first
 * particle to the end of the string is the family, binding the particle(s) to the surname
 * that follows — even when that surname is not in the lexicon. Tokens before the particle
 * are the given name. A leading particle (no given before it) binds only for the
 * unambiguous set above.
 */
export function matchSurnameParticle(tokens: Token[]): Partition | null {
  const i = tokens.findIndex((t) => lexicon.surnameParticles.has(t.key));
  if (i < 0) return null;
  // Need at least one non-particle token after the first particle (the actual surname).
  const tail = tokens.slice(i);
  if (!tail.some((t) => !lexicon.surnameParticles.has(t.key))) return null;
  if (i === 0) {
    if (!LEADING_BIND_PARTICLES.has(tokens[0]!.key)) return null;
    // Case disambiguates a leading particle. A LOWERCASE one ("van Gogh", "de Souza",
    // "von Trapp") is a genuine nobiliary/surname prefix and always binds forward. A
    // CAPITALISED standalone one ("Van Morrison", "Del Shannon", "Du Fu") is far more likely
    // an ordinary given name that happens to spell a particle, so with a single following
    // token it must NOT bind (that would null the given); and a capitalised particle followed
    // by a known surname ("Do Smith") is likewise a given + surname. Let the fallback read
    // those given-first with a populated given.
    const raw = tokens[0]!.raw;
    const firstChar = raw[0] ?? '';
    const capitalised = firstChar === firstChar.toUpperCase() && firstChar !== firstChar.toLowerCase();
    if (capitalised) {
      if (tokens.length < 3) return null;
      const next = tokens[1];
      if (next && lexicon.anySurnameRomanized.has(next.key)) return null;
    }
  }
  // A particle-bound family of 3+ tokens whose LAST token is itself a known standalone
  // Iberian surname is ambiguous between a compound surname ("de Cervantes Saavedra") and a
  // devotional given + surname ("do Carmo" + "Fernandes"); string alone cannot tell them
  // apart, so flag rather than silently resolve.
  const last = tail[tail.length - 1]!;
  const ambiguousCompound = tail.length >= 3 && lexicon.iberianSurnames.has(last.key);
  return {
    given: i > 0 ? joinRaw(tokens.slice(0, i)) : null,
    family: joinRaw(tail),
    orderVerdict: ambiguousCompound ? OrderVerdict.Ambiguous : OrderVerdict.GivenFirst,
    reason: ambiguousCompound
      ? `surname particle "${tokens[i]!.raw}" binds forward, but "${last.raw}" is also a standalone surname — split not resolved`
      : `surname particle "${tokens[i]!.raw}" binds to the family name`,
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
