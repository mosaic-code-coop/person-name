import { describe, it, expect } from 'vitest';
import { split, NameParseError } from '../../src/index';
import { OrderVerdict } from '../../src/enums';

describe('split rules', () => {
  it('strips stacked honorifics and a suffix (fields the corpus scorer ignores)', () => {
    const r = split('Dr. Martin Luther King Jr.');
    expect(r.prefix).toBe('Dr.');
    expect(r.suffix).toBe('Jr.');
    expect(r.given).toBe('Martin');
    expect(r.middle).toBe('Luther');
    expect(r.family).toBe('King');
  });

  it('handles a stacked honorific with no suffix', () => {
    const r = split('Prof. Sir David Attenborough');
    expect(r.prefix).toBe('Prof. Sir');
    expect(r.given).toBe('David');
    expect(r.family).toBe('Attenborough');
  });

  it('keeps a middle initial as middle, not given', () => {
    const r = split('Lt. Col. James P. Anderson Jr.');
    expect(r.prefix).toBe('Lt. Col.');
    expect(r.suffix).toBe('Jr.');
    expect(r.given).toBe('James');
    expect(r.middle).toBe('P.');
    expect(r.family).toBe('Anderson');
  });

  it('groups leading initials into the given', () => {
    const r = split('W. A. Silva');
    expect(r.given).toBe('W. A.');
    expect(r.family).toBe('Silva');
  });

  it('segments space-less Han family-first', () => {
    const r = split('习近平');
    expect(r.family).toBe('习');
    expect(r.given).toBe('近平');
    expect(r.orderVerdict).toBe(OrderVerdict.FamilyFirst);
  });

  it('treats a patronymic as no-family and preserves it in other', () => {
    const r = split('Najib bin Abdul Razak');
    expect(r.given).toBe('Najib');
    expect(r.family).toBeNull();
    expect(r.other).toBe('bin Abdul Razak');
  });

  it('handles the a/l Indian-Malaysian patronymic', () => {
    const r = split('Samy a/l Vellu');
    expect(r.given).toBe('Samy');
    expect(r.family).toBeNull();
  });

  it('detects CJK pinyin family-first', () => {
    const r = split('Mao Zedong');
    expect(r.family).toBe('Mao');
    expect(r.given).toBe('Zedong');
    expect(r.orderVerdict).toBe(OrderVerdict.FamilyFirst);
  });

  it('detects westernised CJK (Western given + CJK surname)', () => {
    const r = split('David Lim Wei Ming');
    expect(r.given).toBe('David');
    expect(r.family).toBe('Lim');
    expect(r.middle).toBe('Wei Ming');
  });

  it('keeps an Iberian two-surname family together', () => {
    const r = split('Gabriel García Márquez');
    expect(r.given).toBe('Gabriel');
    expect(r.family).toBe('García Márquez');
  });

  it('treats an unknown two-token name as a flagged ambiguous best-effort', () => {
    const r = split('Zorbi Qlunk');
    expect(r.orderVerdict).toBe(OrderVerdict.Ambiguous);
    expect(r.given).toBe('Zorbi');
    expect(r.family).toBe('Qlunk');
    expect(r.candidates).toBeTruthy();
  });

  it('uses a family-first locale hint when given', () => {
    const r = split('Park Chan Wook', { locale: 'ko' });
    expect(r.family).toBe('Park');
    expect(r.orderVerdict).toBe(OrderVerdict.FamilyFirst);
    expect(r.localeUsed).toBe('ko');
  });

  it('throws on empty / whitespace input', () => {
    expect(() => split('')).toThrow(NameParseError);
    expect(() => split('   ')).toThrow(NameParseError);
  });
});
