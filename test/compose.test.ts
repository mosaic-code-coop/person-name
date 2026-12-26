import { describe, it, expect } from 'vitest';
import { compose, NameParseError } from '../src/index.js';
import { OrderVerdict } from '../src/enums.js';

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

  it('never-bails on a part other than given/family (middle/prefix/suffix only)', () => {
    expect(compose({ given: null, middle: 'Danger' }).fullName).toBe('Danger');
    expect(compose({ given: null, prefix: 'Dr.' }).fullName).toBe('Dr.');
    expect(compose({ given: null, family: null, suffix: 'Jr.' }).fullName).toBe('Jr.');
  });

  it('does not silently family-order a collision surname on inbound sync (regression)', () => {
    // "Lee"/"Kim" are CJK surnames that also read as Western; with no locale, compose must
    // assemble the safer given-first and flag it, not render "Lee John".
    const lee = compose({ given: 'John', family: 'Lee' });
    expect(lee.fullName).toBe('John Lee');
    expect(lee.orderVerdict).toBe(OrderVerdict.Ambiguous);
    const kim = compose({ given: 'Anna', family: 'Kim' });
    expect(kim.fullName).toBe('Anna Kim');
    expect(kim.orderVerdict).toBe(OrderVerdict.Ambiguous);
  });

  it('infers Hangul family-first and joins without a space (regression)', () => {
    const r = compose({ given: '민준', family: '김' });
    expect(r.fullName).toBe('김민준');
    const explicit = compose({ given: '민준', family: '김' }, { order: OrderVerdict.FamilyFirst });
    expect(explicit.fullName).toBe('김민준');
  });

  it('does NOT reorder/glue an all-Hangul family that is not a known surname (regression)', () => {
    // 조던 (Jordan) is all-Hangul but not a Korean surname; must stay given-first, space-kept.
    const r = compose({ given: '마이클', family: '조던' });
    expect(r.fullName).toBe('마이클 조던');
    const kr = compose({ given: '민준', family: '김' }); // 김 IS a surname → glued family-first
    expect(kr.fullName).toBe('김민준');
  });

  it('does not glue a native title/prefix onto a native family-first name (regression)', () => {
    const r = compose({ given: '민준', family: '김', prefix: '박사' });
    expect(r.fullName).toBe('박사 김민준');
  });

  it('seeds preferredName consistently with given-first assembly for a VN-colliding family (regression)', () => {
    // "Do" collides with a Western name, so compose assembles given-first — preferredName must
    // match that (first token "Mary"), not the vi last-token "Jane".
    const r = compose({ given: 'Mary Jane', family: 'Do' }, { alwaysGuess: true });
    expect(r.fullName).toBe('Mary Jane Do');
    expect(r.preferredName).toBe('Mary');
  });

  it('throws NameParseError on a non-object options argument', () => {
    expect(() => compose({ given: 'John', family: 'Smith' }, null as never)).toThrow(NameParseError);
    expect(() => compose({ given: 'John' }, 'en' as never)).toThrow(NameParseError);
  });

  it('throws when no displayable component is present', () => {
    expect(() => compose({ given: '', family: null })).toThrow(NameParseError);
    expect(() => compose({ given: null, family: '  ' })).toThrow(NameParseError);
    expect(() => compose({ given: null, family: null })).toThrow(NameParseError);
  });

  it('throws NameParseError (not TypeError) on null input or a non-string part', () => {
    expect(() => compose(null as never)).toThrow(NameParseError);
    expect(() => compose({ given: 42 as never })).toThrow(NameParseError);
    expect(() => compose({ given: 'John', family: {} as never })).toThrow(NameParseError);
  });
});
