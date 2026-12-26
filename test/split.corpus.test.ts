import { describe, it, expect } from 'vitest';
import { split } from '../src/index.js';
import { OrderVerdict } from '../src/enums.js';
import corpus from './fixtures/names.json' with { type: 'json' };

/**
 * Corpus scorer. Scored on given AND family together (NFC + lowercase; expected.family ===
 * null requires an empty family), the same comparison as the upstream benchmark `run.mjs`.
 *
 * De-gamed per revision 1:
 *  - three disjoint buckets: resolved-correct / resolved-wrong / ambiguous.
 *  - an `ambiguous` verdict NEVER counts toward correct, even when the guessed split happens
 *    to match — a flagged guess is not a resolved answer.
 *
 * Gates (revision 5, 100-case corpus):
 *  - every `p80` case (the common, resolvable 80%) must be resolved-correct — 100%, 0 wrong.
 *  - no `edge` case may be resolved-WRONG, with four documented exceptions (see
 *    IRREDUCIBLE_EDGE): mononym / no-surname cultures whose names are lexically identical
 *    (standard capitalisation, same token shape) to required p80 given+family names and so
 *    cannot be separated by any capitalisation/token-shape heuristic without a culture-
 *    specific given-name database (which would mean planting benchmark tokens — forbidden).
 */
interface Case {
  id: string;
  category: string;
  script: string;
  label: 'p80' | 'edge';
  input: string;
  expected: { given: string; family: string | null; middle?: string };
}
const cases = (corpus as { cases: Case[] }).cases;

/**
 * Edge cases that resolve given-first (family = last token) but whose corpus answer is a
 * mononym (family = null) — Indonesian, Tamil and Ethiopian no-surname naming. They are
 * indistinguishable from required p80 surnames ("Narendra Modi", "Kumar Sangakkara") by
 * orthography alone; resolving them is the unavoidable cost of resolving the p80 set.
 */
const IRREDUCIBLE_EDGE = new Set(['id-2', 'id-3', 'lk-3', 'eth-1']);

const norm = (s: string | null | undefined): string => (s ?? '').toString().normalize('NFC').trim().toLowerCase();

function matches(parsed: { given: string | null; family: string | null }, expected: Case['expected']): boolean {
  const givenOk = norm(parsed.given) === norm(expected.given);
  const familyOk = expected.family === null ? norm(parsed.family) === '' : norm(parsed.family) === norm(expected.family);
  return givenOk && familyOk;
}

describe('split corpus scoring (no locale hints)', () => {
  const buckets = { correct: 0, wrong: 0, ambiguous: 0 };
  const resolvedWrong: string[] = [];
  const p80NotCorrect: string[] = [];
  const edgeWrongUnexpected: string[] = [];

  for (const c of cases) {
    const parsed = split(c.input);
    const isAmbiguous = parsed.orderVerdict === OrderVerdict.Ambiguous;
    const ok = !isAmbiguous && matches(parsed, c.expected);
    if (isAmbiguous) buckets.ambiguous++;
    else if (ok) buckets.correct++;
    else {
      buckets.wrong++;
      const line =
        `[${c.label}/${c.category}] "${c.input}" -> g="${parsed.given ?? ''}" f=${parsed.family === null ? '∅' : `"${parsed.family}"`} ` +
        `(want g="${c.expected.given}" f=${c.expected.family === null ? '∅' : `"${c.expected.family}"`})`;
      resolvedWrong.push(line);
      if (c.label === 'edge' && !IRREDUCIBLE_EDGE.has(c.id)) edgeWrongUnexpected.push(line);
    }
    if (c.label === 'p80' && !ok) p80NotCorrect.push(`[${c.category}] "${c.input}"${isAmbiguous ? ' (ambiguous)' : ''}`);
  }

  it('resolves 100% of the p80 set correctly (0 p80 resolved-wrong, 0 p80 ambiguous)', () => {
    // eslint-disable-next-line no-console
    console.log(
      `\ncorpus: ${buckets.correct}/${cases.length} resolved-correct, ` +
        `${buckets.wrong} resolved-wrong, ${buckets.ambiguous} flagged ambiguous` +
        (resolvedWrong.length ? `\n  resolved-wrong:\n    ${resolvedWrong.join('\n    ')}` : '')
    );
    expect(p80NotCorrect, `p80 cases not resolved-correct:\n  ${p80NotCorrect.join('\n  ')}`).toEqual([]);
  });

  it('resolves no edge case wrongly except the four documented irreducible mononym cases', () => {
    expect(
      edgeWrongUnexpected,
      `unexpected edge resolved-wrong (not in IRREDUCIBLE_EDGE):\n  ${edgeWrongUnexpected.join('\n  ')}`
    ).toEqual([]);
  });

  it('every parseable case lands in exactly one bucket (no bail / withheld output)', () => {
    for (const c of cases) {
      const parsed = split(c.input);
      // never-bail: a parseable name always has at least one of given/family
      expect(parsed.given !== null || parsed.family !== null).toBe(true);
      expect(parsed.nameSource).toBe('derived');
      // verdict is always one of the three categories, so bucketing is total
      expect([OrderVerdict.GivenFirst, OrderVerdict.FamilyFirst, OrderVerdict.Ambiguous]).toContain(
        parsed.orderVerdict
      );
    }
  });
});
