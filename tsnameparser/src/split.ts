import { normalize } from './normalize';
import { tokenize, joinRaw, type Token } from './tokenize';
import { lexicon } from './lexicon/index';
import { isAllHan, segmentHan } from './detect/script';
import { OrderVerdict } from './enums';
import { NameParseError, type SplitOptions, type SplitResult } from './types';
import type { Partition } from './rules/types';
import { matchPatronymic } from './rules/patronymic';
import { matchSurnameParticle, matchTwoSurname } from './rules/iberian';
import { matchWesternisedCjk, matchCjkFamilyFirst, matchVietnamese } from './rules/cjk';
import { defaultWestern } from './rules/western';

const FAMILY_FIRST_LOCALES = new Set(['zh', 'ja', 'ko', 'vi', 'hu', 'zh-cn', 'zh-tw', 'ja-jp']);

function stripAffixes(tokens: Token[]): { prefix: Token[]; core: Token[]; suffix: Token[] } {
  let start = 0;
  let end = tokens.length;
  while (end - start > 1 && lexicon.honorifics.has(tokens[start]!.key)) start++;
  while (end - start > 1 && lexicon.suffixes.has(tokens[end - 1]!.key)) end--;
  return { prefix: tokens.slice(0, start), core: tokens.slice(start, end), suffix: tokens.slice(end) };
}

/** Core partition from the detection rule stack. */
function partition(core: Token[], locale: string | undefined): Partition {
  // Single token: Han segmentation, else mononym.
  if (core.length === 1) {
    const only = core[0]!;
    if (isAllHan(only.raw)) {
      const seg = segmentHan(only.raw);
      if (seg) {
        return {
          given: seg.given,
          family: seg.family,
          orderVerdict: OrderVerdict.FamilyFirst,
          reason: 'Han surname-prefix segmentation',
        };
      }
    }
    return {
      given: only.raw,
      family: null,
      orderVerdict: OrderVerdict.GivenFirst,
      reason: 'mononym — single token, no family name',
    };
  }

  // Explicit family-first locale hint: surname is the first token (unless it is a
  // patronymic construction, handled below first).
  const localeFamilyFirst =
    locale !== undefined && FAMILY_FIRST_LOCALES.has(locale.toLowerCase()) && !core.some((t) => lexicon.patronymicMarkers.has(t.key));

  const rules: Array<Partition | null> = [
    matchPatronymic(core),
    matchWesternisedCjk(core),
    matchVietnamese(core),
    matchCjkFamilyFirst(core),
    matchSurnameParticle(core),
    matchTwoSurname(core),
  ];
  for (const r of rules) {
    if (r) return r;
  }

  if (localeFamilyFirst) {
    const first = core[0]!;
    return {
      given: joinRaw(core.slice(1)),
      family: first.raw,
      orderVerdict: OrderVerdict.FamilyFirst,
      reason: `locale "${locale}" is family-first; family = first token "${first.raw}"`,
    };
  }

  return defaultWestern(core);
}

export function split(fullName: string, opts: SplitOptions = {}): SplitResult {
  if (typeof fullName !== 'string') {
    throw new NameParseError('split() requires a string');
  }
  const normalized = normalize(fullName);
  if (normalized === '') {
    throw new NameParseError('split() requires a non-empty name');
  }

  const tokens = tokenize(normalized);
  const { prefix, core, suffix } = stripAffixes(tokens);
  const p = partition(core, opts.locale);

  const result: SplitResult = {
    given: p.given,
    family: p.family,
    orderVerdict: p.orderVerdict,
    nameSource: 'derived',
  };
  if (p.middle) result.middle = p.middle;
  if (prefix.length > 0) result.prefix = joinRaw(prefix);
  if (suffix.length > 0) result.suffix = joinRaw(suffix);
  if (p.other) result.other = p.other;
  if (opts.locale !== undefined) result.localeUsed = opts.locale;

  if (p.orderVerdict === OrderVerdict.Ambiguous) {
    result.candidates = [
      { given: p.given, family: p.family, reason: p.reason },
      { given: p.family, family: p.given, reason: 'alternative: family-first reading' },
    ];
  }
  return result;
}
