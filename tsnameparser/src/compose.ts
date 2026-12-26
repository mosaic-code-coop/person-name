import { lexicon } from './lexicon/index';
import { foldKey } from './normalize';
import { isAllHan } from './detect/script';
import { isFamilyFirstLocale } from './locale';
import { NameSource, OrderVerdict } from './enums';
import { NameParseError, type ComposeInput, type ComposeOptions, type ComposeResult } from './types';

const blank = (s: string | null | undefined): boolean => s === null || s === undefined || s.trim() === '';

function isHanChar(ch: string | undefined): boolean {
  return ch !== undefined && /\p{Script=Han}/u.test(ch);
}

/** Join segments with a single space, except between two adjacent Han segments (no space). */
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
    out += isHanChar(prevLast) && isHanChar(curFirst) ? seg : ` ${seg}`;
  }
  return out;
}

/** Does the family token look family-first (CJK/Vietnamese surname, or Han script)? */
function familyLooksFamilyFirst(family: string): boolean {
  if (isAllHan(family)) return true;
  const firstToken = foldKey(family.split(' ')[0] ?? '');
  return (
    lexicon.cjkRomanized.has(firstToken) ||
    lexicon.jaRomaji.has(firstToken) ||
    lexicon.viSurnames.has(firstToken)
  );
}

type Assembly = 'given-first' | 'family-first';

/**
 * Decide assembly direction and the verdict reported to the caller. An explicit `order`
 * or `locale` yields a RESOLVED verdict. Inferring the direction from the part shape is a
 * guess, so the verdict is `ambiguous` (§8: a guess is never presented as resolved) even
 * though we still assemble in the inferred direction so the sync proceeds.
 */
function resolveOrder(input: ComposeInput, opts: ComposeOptions): { assembly: Assembly; verdict: OrderVerdict } {
  if (opts.order !== undefined) {
    const assembly: Assembly = opts.order === OrderVerdict.FamilyFirst ? 'family-first' : 'given-first';
    return { assembly, verdict: opts.order };
  }
  if (opts.locale !== undefined) {
    return isFamilyFirstLocale(opts.locale)
      ? { assembly: 'family-first', verdict: OrderVerdict.FamilyFirst }
      : { assembly: 'given-first', verdict: OrderVerdict.GivenFirst };
  }
  // A given-only compose (no family) is unambiguously given-only — not a guess.
  if (blank(input.family)) {
    return { assembly: 'given-first', verdict: OrderVerdict.GivenFirst };
  }
  // Family present, no explicit order/locale: infer direction, but flag it as a guess.
  const assembly: Assembly = familyLooksFamilyFirst(input.family as string) ? 'family-first' : 'given-first';
  return { assembly, verdict: OrderVerdict.Ambiguous };
}

function seedPreferred(given: string, locale: string | undefined): string | undefined {
  const tokens = given.split(' ').filter(Boolean);
  if (tokens.length === 0) return undefined;
  if (locale !== undefined && (locale.toLowerCase() === 'vi' || locale.toLowerCase().startsWith('vi-'))) {
    return tokens[tokens.length - 1];
  }
  return tokens[0];
}

export function compose(input: ComposeInput, opts: ComposeOptions = {}): ComposeResult {
  if (blank(input.given) && blank(input.family) && blank(input.other)) {
    throw new NameParseError('compose() requires at least one of given/family/other');
  }

  const given = blank(input.given) ? '' : (input.given as string).trim();
  const family = blank(input.family) ? '' : (input.family as string).trim();
  const middle = blank(input.middle) ? '' : (input.middle as string).trim();
  const prefix = blank(input.prefix) ? '' : (input.prefix as string).trim();
  const suffix = blank(input.suffix) ? '' : (input.suffix as string).trim();
  const other = blank(input.other) ? '' : (input.other as string).trim();

  const { assembly, verdict } = resolveOrder(input, opts);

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

  if (opts.alwaysGuess === true) {
    const seeded = seedPreferred(given, opts.locale);
    if (seeded !== undefined) result.preferredName = seeded;
  }

  return result;
}
