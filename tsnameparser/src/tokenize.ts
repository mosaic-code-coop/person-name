import { foldKey } from './normalize';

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

export function joinRaw(tokens: Token[]): string {
  return tokens.map((t) => t.raw).join(' ');
}
