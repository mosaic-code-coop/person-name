import { describe, it, expect } from 'vitest';
import { split, compose } from '../src/index';
import corpus from './fixtures/names.json';

interface Case { input: string }
const cases = (corpus as { cases: Case[] }).cases;

const sortedTokens = (s: string): string[] =>
  s.normalize('NFC').toLowerCase().split(/\s+/).filter(Boolean).sort();

describe('round-trip split -> compose', () => {
  it('preserves all tokens (no data loss) for every corpus case', () => {
    for (const c of cases) {
      const s = split(c.input);
      const r = compose(
        {
          given: s.given,
          family: s.family,
          ...(s.middle ? { middle: s.middle } : {}),
          ...(s.prefix ? { prefix: s.prefix } : {}),
          ...(s.suffix ? { suffix: s.suffix } : {}),
          ...(s.other ? { other: s.other } : {}),
        },
        { order: s.orderVerdict }
      );
      expect(sortedTokens(r.fullName), `round-trip lost/added tokens for "${c.input}" -> "${r.fullName}"`).toEqual(
        sortedTokens(c.input)
      );
    }
  });

  it('exactly restores western-baseline inputs', () => {
    for (const input of ['John Smith', 'Mary Jane Watson']) {
      const s = split(input);
      const r = compose(
        { given: s.given, family: s.family, ...(s.middle ? { middle: s.middle } : {}) },
        { order: s.orderVerdict }
      );
      expect(r.fullName).toBe(input);
    }
  });

  it('restores space-less Han without inserting a space', () => {
    const s = split('习近平');
    const r = compose({ given: s.given, family: s.family }, { order: s.orderVerdict });
    expect(r.fullName).toBe('习近平');
  });
});
