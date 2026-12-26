/**
 * Input normalisation shared by split and the benchmark scorer.
 * NFC + collapse internal whitespace + trim. Display spelling (case, diacritics) is
 * preserved; matching against the lexicon lower-cases a separate key.
 */
export function normalize(input: string): string {
  return input.normalize('NFC').replace(/\s+/g, ' ').trim();
}

/** Case-fold key for lexicon lookup (NFC + lowercase; diacritics retained). */
export function foldKey(token: string): string {
  return token.normalize('NFC').toLowerCase();
}
