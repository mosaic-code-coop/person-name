import { foldKey } from './normalize.js';

export interface Token {
  /** Original display spelling. */
  raw: string;
  /** Lower-cased NFC key for lexicon lookup. */
  key: string;
}

/** Split a normalised name string into whitespace-separated tokens. */
export function tokenize(normalized: string): Token[] {
  if (normalized === '') return [];
  return normalized.split(' ').map((raw) => ({ raw, key: foldKey(raw) }));
}

/** A single-letter initial, with or without a trailing dot: "W", "W.", "A.". */
export function isInitial(raw: string): boolean {
  return /^\p{Lu}\.?$/u.test(raw);
}

/** True if the token carries any non-ASCII letter (diacritics, native script). */
export function hasNonAscii(raw: string): boolean {
  return /[^\u0000-\u007F]/.test(raw);
}

export function joinRaw(tokens: Token[]): string {
  return tokens.map((t) => t.raw).join(' ');
}
