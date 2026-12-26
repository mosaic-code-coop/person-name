import { describe, it, expect } from 'vitest';
import { split, compose } from '../src/index.js';
import { OrderVerdict } from '../src/enums.js';
import corpus from './fixtures/names.json' with { type: 'json' };

interface Case { id: string; category: string; input: string }
const cases = (corpus as { cases: Case[] }).cases;

const nfc = (s: string): string => s.normalize('NFC');
const multiset = (s: string): string[] => nfc(s).toLowerCase().split(/\s+/).filter(Boolean).sort();

function recompose(input: string): { fullName: string; verdict: OrderVerdict } {
  const s = split(input);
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
  return { fullName: r.fullName, verdict: s.orderVerdict };
}

// Categories whose canonical form a linear parts→fullName compose cannot reproduce verbatim:
//  - singaporean-chinese: family sits in second position (given FAMILY given…).
//  - japanese-kanji-spaced: native Han composes space-less, dropping the input's stray space.
//  - comma-form: "Family, Given" input re-emits as "Given Family" (the comma is punctuation,
//    not a token). These differ in spacing/punctuation/order, not in name content.
//  - nickname-quoted / parenthetical-nickname: a mid-string nickname is moved to `other` (it is
//    neither given, middle, nor family), which compose re-emits trailing — the token is kept,
//    its mid-string position is not.
const structuralException = new Set([
  'singaporean-chinese',
  'japanese-kanji-spaced',
  'comma-form',
  'nickname-quoted',
  'parenthetical-nickname',
]);

describe('round-trip split -> compose', () => {
  it('exactly restores every RESOLVED case (order preserved, not just token multiset)', () => {
    for (const c of cases) {
      const { fullName, verdict } = recompose(c.input);
      if (verdict === OrderVerdict.Ambiguous || structuralException.has(c.category)) continue;
      expect(nfc(fullName), `resolved round-trip changed order for "${c.input}" -> "${fullName}"`).toBe(nfc(c.input));
    }
  });

  it('never loses or adds a token for ANY case except the documented structural exceptions', () => {
    for (const c of cases) {
      if (structuralException.has(c.category)) continue;
      const { fullName } = recompose(c.input);
      expect(multiset(fullName), `round-trip lost/added tokens for "${c.input}" -> "${fullName}"`).toEqual(
        multiset(c.input)
      );
    }
  });

  it('restores space-less Han without inserting a space', () => {
    const s = split('习近平');
    const r = compose({ given: s.given, family: s.family }, { order: s.orderVerdict });
    expect(r.fullName).toBe('习近平');
  });

  it('restores space-less Hangul without inserting a space', () => {
    const s = split('김민준');
    const r = compose({ given: s.given, family: s.family }, { order: s.orderVerdict });
    expect(r.fullName).toBe('김민준');
  });
});
