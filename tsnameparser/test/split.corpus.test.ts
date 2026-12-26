import { describe, it, expect } from 'vitest';
import { split } from '../src/index';
import { OrderVerdict } from '../src/enums';
import corpus from './fixtures/names.json';

/**
 * Corpus scorer — mirrors the benchmark `run.mjs` exactly so results stay comparable to
 * the published baselines (parse-full-name 26%, humanparser 35%, nameparser 42%).
 * Scored on given AND family together; `expected.family === null` requires empty family.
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

function scoreCase(parsed: { given: string | null; family: string | null }, expected: Case['expected']): boolean {
  const givenOk = norm(parsed.given) === norm(expected.given);
  const familyOk = expected.family === null ? norm(parsed.family) === '' : norm(parsed.family) === norm(expected.family);
  return givenOk && familyOk;
}

describe('split corpus scoring (no locale hints)', () => {
  const buckets = { correct: 0, wrong: 0, ambiguous: 0 };
  const byCategory = new Map<string, { n: number; correct: number }>();
  const misses: string[] = [];

  for (const c of cases) {
    const parsed = split(c.input);
    const ok = scoreCase(parsed, c.expected);
    if (ok) buckets.correct++;
    else {
      buckets.wrong++;
      misses.push(`[${c.category}] "${c.input}" -> g="${parsed.given ?? ''}" f=${parsed.family === null ? '∅' : `"${parsed.family}"`} (want g="${c.expected.given}" f=${c.expected.family === null ? '∅' : `"${c.expected.family}"`})`);
    }
    if (parsed.orderVerdict === OrderVerdict.Ambiguous) buckets.ambiguous++;
    const agg = byCategory.get(c.category) ?? { n: 0, correct: 0 };
    agg.n++;
    if (ok) agg.correct++;
    byCategory.set(c.category, agg);
  }

  it('beats the nameparser floor (>= 25/57, strictly above 24/57 = 42%)', () => {
    // eslint-disable-next-line no-console
    console.log(
      `\ncorpus: ${buckets.correct}/${cases.length} correct (${((100 * buckets.correct) / cases.length).toFixed(0)}%), ` +
        `${buckets.wrong} wrong, ${buckets.ambiguous} flagged ambiguous\n` +
        [...byCategory.entries()].sort().map(([k, v]) => `  ${k.padEnd(20)} ${v.correct}/${v.n}`).join('\n') +
        (misses.length ? `\n  misses:\n    ${misses.join('\n    ')}` : '')
    );
    expect(buckets.correct).toBeGreaterThanOrEqual(25);
  });

  it('every parseable case lands in exactly one bucket (no bail / withheld output)', () => {
    for (const c of cases) {
      const parsed = split(c.input);
      // given and family are never both null for a parseable name
      expect(parsed.given !== null || parsed.family !== null).toBe(true);
      expect(parsed.nameSource).toBe('derived');
    }
  });
});
