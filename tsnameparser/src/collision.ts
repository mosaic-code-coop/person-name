import { lexicon } from './lexicon/index.js';

/**
 * Romanised East-Asian surnames that also commonly occur as Western given/surnames. A lone
 * match on one of these is NOT enough to RESOLVE East-Asian family-first order — doing so
 * would silently flip a Western name ("Lee Harvey", "Tan Mortensen", "John Lee"). Shared by
 * split (detection) and compose (order inference) so the two directions stay consistent.
 *
 * NOTE: `le`/`do`/`ho` also appear in `VI_COLLIDING` in `rules/cjk.ts`, which guards the
 * separate Vietnamese-surname path; keep the two in step if either changes.
 */
const COLLIDING_ROMANIZED: ReadonlySet<string> = new Set([
  'lee', 'tan', 'ng', 'chan', 'sun', 'kim', 'park', 'li', 'ong', 'le', 'do', 'ho',
]);

/** True if a romanised surname key is too collision-prone to resolve East-Asian order alone. */
export function isCollidingRomanized(key: string): boolean {
  return COLLIDING_ROMANIZED.has(key) || lexicon.westernSurnames.has(key);
}
