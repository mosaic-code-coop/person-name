/**
 * Locale → order table, shared by split and compose so the two directions can never
 * drift. These locales write the family name before the given name(s).
 */
const FAMILY_FIRST_LOCALES: ReadonlySet<string> = new Set([
  'zh',
  'ja',
  'ko',
  'vi',
  'hu',
  'zh-cn',
  'zh-tw',
  'ja-jp',
]);

export function isFamilyFirstLocale(locale: string): boolean {
  return FAMILY_FIRST_LOCALES.has(locale.toLowerCase());
}
