import { describe, it, expect } from 'vitest';
import { compose, NameParseError } from '../src/index';
import { OrderVerdict } from '../src/enums';

describe('compose', () => {
  it('rejoins an Iberian surname particle atomically', () => {
    const r = compose({ given: 'José', family: 'da Silva' }, { order: OrderVerdict.GivenFirst });
    expect(r.fullName).toBe('José da Silva');
  });

  it('keeps a two-surname family intact', () => {
    const r = compose({ given: 'Gabriel', family: 'García Márquez' }, { order: OrderVerdict.GivenFirst });
    expect(r.fullName).toBe('Gabriel García Márquez');
  });

  it('is mononym-safe — no trailing/leading space when family is null', () => {
    const r = compose({ given: 'Prince', family: null });
    expect(r.fullName).toBe('Prince');
    expect(r.fullName).not.toMatch(/^\s|\s$/);
  });

  it('renders family-first when told the order', () => {
    const r = compose({ given: 'Guan Eng', family: 'Lim' }, { order: OrderVerdict.FamilyFirst });
    expect(r.fullName).toBe('Lim Guan Eng');
  });

  it('places a Vietnamese middle between family and given in family-first order', () => {
    const r = compose({ given: 'An', family: 'Nguyễn', middle: 'Văn' }, { order: OrderVerdict.FamilyFirst });
    expect(r.fullName).toBe('Nguyễn Văn An');
  });

  it('surfaces ambiguous order rather than silently western-ordering', () => {
    const r = compose({ given: 'Alex', family: 'Sakamoto' }, { order: OrderVerdict.Ambiguous });
    expect(r.orderVerdict).toBe(OrderVerdict.Ambiguous);
    expect(r.ambiguousReason).toBeTruthy();
    expect(r.fullName).toBe('Alex Sakamoto');
  });

  it('flags an INFERRED order as ambiguous, never resolved (Western surname colliding with the CJK lexicon)', () => {
    const r = compose({ given: 'David', family: 'Lee' }); // "Lee" is in the CJK lexicon; no order/locale given
    expect(r.orderVerdict).toBe(OrderVerdict.Ambiguous);
    expect(r.ambiguousReason).toBeTruthy();
  });

  it('treats an explicit order/locale as resolved (not a guess)', () => {
    expect(compose({ given: 'David', family: 'Lee' }, { order: OrderVerdict.GivenFirst }).orderVerdict).toBe(
      OrderVerdict.GivenFirst
    );
    expect(compose({ given: 'Jinping', family: 'Xi' }, { locale: 'zh' }).orderVerdict).toBe(OrderVerdict.FamilyFirst);
  });

  it('does NOT seed preferredName by default', () => {
    const r = compose({ given: 'Nguyễn Văn An', family: 'Nguyễn' });
    expect(r.preferredName).toBeUndefined();
  });

  it('seeds a locale-appropriate preferredName when alwaysGuess is on', () => {
    const western = compose({ given: 'Mary Jane', family: 'Watson' }, { alwaysGuess: true });
    expect(western.preferredName).toBe('Mary');
    const viet = compose({ given: 'Chí Minh', family: 'Hồ' }, { alwaysGuess: true, locale: 'vi' });
    expect(viet.preferredName).toBe('Minh');
  });

  it('throws when no displayable component is present', () => {
    expect(() => compose({ given: '', family: null })).toThrow(NameParseError);
    expect(() => compose({ given: null, family: '  ' })).toThrow(NameParseError);
  });
});
