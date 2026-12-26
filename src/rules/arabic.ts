import { lexicon } from '../lexicon/index.js';
import { joinRaw, type Token } from '../tokenize.js';
import { OrderVerdict } from '../enums.js';
import type { Partition } from './types.js';

/** A bare Arabic definite article standing as its own token ("Abd al Aziz"). */
const ARTICLES = new Set(['al', 'el', 'ul']);

/** Strip a leading Arabic definite article (Latin al-/el-/ul-, or Arabic ال) from an attribute key. */
function attributeKey(key: string): string {
  return key.replace(/^(al|el|ul)-/, '').replace(/^ال/u, '');
}

/**
 * Theophoric "servant-of" compound given: "Abdul Rahman", "Abd al-Aziz", "Abdel Fattah",
 * عبد الرحمن. The ʿAbd element plus a divine attribute (ʿAbd al-X = "servant of the X") is ONE
 * given name, not a given + surname — so splitting it as given="Abdul", family="Rahman" is
 * wrong. Gated on a divine-attribute lexicon so "Abdul Khan" (Khan is not an attribute) is left
 * to the Western default. The Abd element plus the attribute (plus any leading given tokens)
 * become the given; any remaining token(s) are the family (null when none — the dominant
 * no-inherited-surname shape for these names).
 */
export function matchTheophoricGiven(tokens: Token[]): Partition | null {
  if (tokens.length < 2) return null;
  const i = tokens.findIndex((t) => lexicon.abdPrefixes.has(t.key));
  if (i < 0 || i + 1 >= tokens.length) return null;

  // The attribute usually follows directly ("Abdul Rahman", "Abd al-Aziz"); allow a bare
  // article token between them ("Abd al Aziz").
  let attrIdx = i + 1;
  if (ARTICLES.has(tokens[attrIdx]!.key) && attrIdx + 1 < tokens.length) attrIdx = i + 2;
  if (!lexicon.divineAttributes.has(attributeKey(tokens[attrIdx]!.key))) return null;

  const given = joinRaw(tokens.slice(0, attrIdx + 1));
  const familyTokens = tokens.slice(attrIdx + 1);
  const family = familyTokens.length > 0 ? joinRaw(familyTokens) : null;
  return {
    given,
    family,
    orderVerdict: OrderVerdict.GivenFirst,
    reason: `theophoric compound given "${given}" (ʿAbd + divine attribute) — one given unit`,
  };
}

/** Arabic-script definite article prefix (ال). */
const ARABIC_AL = /^ال/u;
/** Arabic nisba adjectives (relational surnames: al-Fārisī, al-Miṣrī) end in the yaa suffix. */
const NISBA_YAA = /ي$/u;

/**
 * Arabic-script nisba surname: a final token written in Arabic with the definite article ال and
 * the nisba (relational) yaa suffix ي — "الفارسي" (al-Fārisī, "the Persian"), "الدمشقي". This is
 * the Arabic-script equivalent of the Latin al-/el- nisba already handled in the Western
 * fallback, so the preceding tokens are the given and the nisba is the family.
 *
 * The yaa gate is deliberate: an `al-X` epithet bound to the given ("فاطمة الزهراء", al-Zahrāʾ —
 * ends in hamza ء, not yaa) is NOT a nisba surname, so it is left ambiguous rather than
 * mis-resolved into a family name.
 */
export function matchArabicNisba(tokens: Token[]): Partition | null {
  if (tokens.length < 2) return null;
  const last = tokens[tokens.length - 1]!;
  if (last.raw.length < 4 || !ARABIC_AL.test(last.raw) || !NISBA_YAA.test(last.raw)) return null;
  return {
    given: joinRaw(tokens.slice(0, tokens.length - 1)),
    family: last.raw,
    orderVerdict: OrderVerdict.GivenFirst,
    reason: `Arabic nisba surname "${last.raw}" (definite article + nisba yaa)`,
  };
}
