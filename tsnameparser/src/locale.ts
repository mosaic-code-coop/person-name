/**
 * Locale → order table, shared by split and compose so the two directions can never
 * drift. These base languages write the family name before the given name(s). Matching
 * is on the primary language subtag, so any region/script variant (zh-CN, zh-Hant,
 * zh-SG, ko-KR, ja-JP) resolves the same as its base language.
 */
const FAMILY_FIRST_LANGS: ReadonlySet<string> = new Set(['zh', 'ja', 'ko', 'vi', 'hu']);

/** Primary language subtag, lower-cased: 'zh-SG' -> 'zh', 'ko-KR' -> 'ko'. */
export function baseLang(locale: string): string {
  return locale.toLowerCase().split('-')[0] ?? '';
}

export function isFamilyFirstLocale(locale: string): boolean {
  return FAMILY_FIRST_LANGS.has(baseLang(locale));
}
