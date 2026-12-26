import { lexicon } from './lexicon/index.js';
import { foldKey } from './normalize.js';
import { isAllHan, isAllHangul, isSpacelessScriptChar } from './detect/script.js';
import { isCollidingRomanized } from './collision.js';
import { isFamilyFirstLocale, baseLang } from './locale.js';
import { NameSource, OrderVerdict } from './enums.js';
import { NameParseError, type ComposeInput, type ComposeOptions, type ComposeResult } from './types.js';

const blank = (s: string | null | undefined): boolean => s === null || s === undefined || s.trim() === '';

/** Coerce a part to a trimmed string, rejecting non-string/non-null values with NameParseError. */
function str(value: unknown, field: string): string {
  if (value === null || value === undefined) return '';
  if (typeof value !== 'string') {
    throw new NameParseError(`compose() field "${field}" must be a string, got ${typeof value}`);
  }
  return value.trim();
}

/**
 * Join segments with a single space, except between two adjacent native-script segments
 * (Han or Hangul) which are written with no separating space — so "김" + "민준" → "김민준".
 */
function joinSegments(segments: string[]): string {
  const parts = segments.filter((s) => s.trim() !== '');
  let out = '';
  for (let i = 0; i < parts.length; i++) {
    const seg = parts[i]!;
    if (i === 0) {
      out = seg;
      continue;
    }
    const prevLast = out[out.length - 1];
    const curFirst = seg[0];
    out += isSpacelessScriptChar(prevLast) && isSpacelessScriptChar(curFirst) ? seg : ` ${seg}`;
  }
  return out;
}

/** Case-folded first token of a (possibly multi-token) family name. */
function firstTokenKey(family: string): string {
  return foldKey(family.split(' ')[0] ?? '');
}

/**
 * Does the family token look family-first? Native CJK/Hangul script always does. A romanised
 * East-Asian/Vietnamese surname does too — EXCEPT the collision-prone ones (Lee/Kim/Le/…)
 * that also read as Western names: those must not make compose silently assume family-first
 * ("John"/"Lee" → "John Lee", flagged, not "Lee John"). Mirrors split's collision guard.
 */
function familyLooksFamilyFirst(family: string): boolean {
  if (isAllHan(family) || isAllHangul(family)) return true;
  const key = firstTokenKey(family);
  if (isCollidingRomanized(key)) return false;
  return lexicon.eastAsianSurnameRomanized.has(key) || lexicon.viSurnames.has(key);
}

/** Does the family token look Vietnamese (for preferredName seeding of the last given token)? */
function familyLooksVietnamese(family: string): boolean {
  return lexicon.viSurnames.has(firstTokenKey(family));
}

type Assembly = 'given-first' | 'family-first';

/**
 * Decide assembly direction, the verdict reported to the caller, and the effective locale.
 * An explicit `order` or `locale` yields a RESOLVED verdict. Inferring the direction from
 * the part shape is a guess, so the verdict is `ambiguous` (a guess is never presented as
 * resolved) even though we still assemble in the inferred direction so the sync proceeds.
 */
function resolveOrder(
  family: string,
  opts: ComposeOptions
): { assembly: Assembly; verdict: OrderVerdict; locale: string | undefined } {
  if (opts.order !== undefined) {
    const assembly: Assembly = opts.order === OrderVerdict.FamilyFirst ? 'family-first' : 'given-first';
    return { assembly, verdict: opts.order, locale: opts.locale };
  }
  if (opts.locale !== undefined) {
    return isFamilyFirstLocale(opts.locale)
      ? { assembly: 'family-first', verdict: OrderVerdict.FamilyFirst, locale: opts.locale }
      : { assembly: 'given-first', verdict: OrderVerdict.GivenFirst, locale: opts.locale };
  }
  // A given-only compose (no family) is unambiguously given-only — not a guess.
  if (blank(family)) {
    return { assembly: 'given-first', verdict: OrderVerdict.GivenFirst, locale: undefined };
  }
  // Family present, no explicit order/locale: infer direction, but flag it as a guess, and
  // infer a locale so preferredName seeding matches the inferred tradition.
  const familyFirst = familyLooksFamilyFirst(family);
  const inferredLocale = familyLooksVietnamese(family) ? 'vi' : undefined;
  return {
    assembly: familyFirst ? 'family-first' : 'given-first',
    verdict: OrderVerdict.Ambiguous,
    locale: inferredLocale,
  };
}

function seedPreferred(given: string, locale: string | undefined): string | undefined {
  const tokens = given.split(' ').filter(Boolean);
  if (tokens.length === 0) return undefined;
  if (locale !== undefined && baseLang(locale) === 'vi') {
    return tokens[tokens.length - 1];
  }
  return tokens[0];
}

export function compose(input: ComposeInput, opts: ComposeOptions = {}): ComposeResult {
  if (input === null || typeof input !== 'object') {
    throw new NameParseError('compose() requires a parts object');
  }
  if (opts !== undefined && (opts === null || typeof opts !== 'object')) {
    throw new NameParseError('compose() options must be an object');
  }
  const options: ComposeOptions = opts ?? {};

  const given = str(input.given, 'given');
  const family = str(input.family, 'family');
  const middle = str(input.middle, 'middle');
  const prefix = str(input.prefix, 'prefix');
  const suffix = str(input.suffix, 'suffix');
  const other = str(input.other, 'other');

  // Never-bail: any single displayable component yields a best-effort fullName. Only an
  // input with no displayable component at all is unparseable.
  if (given === '' && family === '' && middle === '' && prefix === '' && suffix === '' && other === '') {
    throw new NameParseError('compose() requires at least one displayable component');
  }

  const { assembly, verdict, locale } = resolveOrder(family, options);

  const segments =
    assembly === 'family-first'
      ? [prefix, family, middle, given, other, suffix]
      : [prefix, given, middle, family, other, suffix];

  const result: ComposeResult = {
    fullName: joinSegments(segments),
    orderVerdict: verdict,
    nameSource: NameSource.Derived,
  };

  if (verdict === OrderVerdict.Ambiguous) {
    result.ambiguousReason = `order not resolved from parts/locale; assembled ${assembly} as a flagged best-effort guess`;
  }

  if (options.alwaysGuess === true) {
    const seeded = seedPreferred(given, locale);
    if (seeded !== undefined) result.preferredName = seeded;
  }

  return result;
}
