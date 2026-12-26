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
 *  - the gate is on resolved-correct only (>= 25/57, strictly ABOVE nameparser's 24/57 floor).
 */
interface Case {
  id: string;
  category: string;
  script: string;
  input: string;
  expected: { given: string; family: string | null; middle?: string };
}
const cases = (corpus as { cases: Case[] }).cases;

const norm = (s: string | null | undefined): string => (s ?? '').toString().normalize('NFC').trim().toLowerCase();

function matches(parsed: { given: string | null; family: string | null }, expected: Case['expected']): boolean {
  const givenOk = norm(parsed.given) === norm(expected.given);
  const familyOk = expected.family === null ? norm(parsed.family) === '' : norm(parsed.family) === norm(expected.family);
  return givenOk && familyOk;
}

describe('split corpus scoring (no locale hints)', () => {
  const buckets = { correct: 0, wrong: 0, ambiguous: 0 };
  const resolvedWrong: string[] = [];
  const byCategory = new Map<string, { n: number; correct: number }>();

  for (const c of cases) {
    const parsed = split(c.input);
    const isAmbiguous = parsed.orderVerdict === OrderVerdict.Ambiguous;
    const ok = !isAmbiguous && matches(parsed, c.expected);
    if (isAmbiguous) buckets.ambiguous++;
    else if (ok) buckets.correct++;
    else {
      buckets.wrong++;
      resolvedWrong.push(
        `[${c.category}] "${c.input}" -> g="${parsed.given ?? ''}" f=${parsed.family === null ? '∅' : `"${parsed.family}"`} ` +
          `(want g="${c.expected.given}" f=${c.expected.family === null ? '∅' : `"${c.expected.family}"`})`
      );
    }
    const agg = byCategory.get(c.category) ?? { n: 0, correct: 0 };
    agg.n++;
    if (ok) agg.correct++;
    byCategory.set(c.category, agg);
  }

  it('resolved-correct beats the nameparser floor (>= 25/57, strictly above 24/57 = 42%), ambiguous excluded', () => {
    // eslint-disable-next-line no-console
    console.log(
      `\ncorpus: ${buckets.correct}/${cases.length} resolved-correct ` +
        `(${((100 * buckets.correct) / cases.length).toFixed(0)}%), ` +
        `${buckets.wrong} resolved-wrong, ${buckets.ambiguous} flagged ambiguous\n` +
        [...byCategory.entries()].sort().map(([k, v]) => `  ${k.padEnd(20)} ${v.correct}/${v.n}`).join('\n') +
        (resolvedWrong.length ? `\n  resolved-wrong:\n    ${resolvedWrong.join('\n    ')}` : '')
    );
    expect(buckets.correct).toBeGreaterThanOrEqual(25);
  });

  it('the three buckets partition the corpus exactly (no case double-counted or dropped)', () => {
    expect(buckets.correct + buckets.wrong + buckets.ambiguous).toBe(cases.length);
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
