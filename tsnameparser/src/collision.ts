import { lexicon } from './lexicon/index.js';

/**
 * Romanised East-Asian surnames that also commonly occur as Western given/surnames. A lone
 * match on one of these is NOT enough to RESOLVE East-Asian family-first order — doing so
 * would silently flip a Western name ("Lee Harvey", "Tan Mortensen", "John Lee"). Shared by
 * split (detection) and compose (order inference) so the two directions stay consistent.
 */
const COLLIDING_ROMANIZED: ReadonlySet<string> = new Set([
  'lee', 'tan', 'ng', 'chan', 'sun', 'kim', 'park', 'li', 'ong', 'le', 'do', 'ho',
]);

/**
 * Short ASCII Vietnamese surnames that also read as ordinary English/Dutch words (le/do/ho
 * overlap with the romanised set above), so a bare match on one is not enough to resolve
 * Vietnamese order without further evidence. Lives here so the collision lists stay in one
 * place rather than two kept in step by comment.
 */
export const VI_COLLIDING: ReadonlySet<string> = new Set(['le', 'do', 'ho', 'vu', 'vo', 'ngo']);

/** True if a romanised surname key is too collision-prone to resolve East-Asian order alone. */
export function isCollidingRomanized(key: string): boolean {
  return COLLIDING_ROMANIZED.has(key) || lexicon.westernSurnames.has(key);
}
