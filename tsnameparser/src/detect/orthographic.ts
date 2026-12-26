/**
 * Secondary orthographic / n-gram signals for tokens the surname lexicon does not know.
 * These PROPOSE a family-first origin; they never force a side on their own (alone they
 * leave the verdict ambiguous) and never produce a number.
 */

const VI_DIACRITICS = /[ơưăâêôđếộồ ̀ ́ ̉ ̃ ̣]/u;
const PINYIN_ONSET = /^(x|q|zh|hs|ts)/i;
const JA_ENDING = /(mura|yama|kawa|moto|shita|hashi|saki)$/i;

export function looksVietnamese(token: string): boolean {
  return VI_DIACRITICS.test(token.normalize('NFC'));
}

export function looksChinesePinyin(token: string): boolean {
  return PINYIN_ONSET.test(token);
}

export function looksJapaneseRomaji(token: string): boolean {
  return JA_ENDING.test(token);
}
