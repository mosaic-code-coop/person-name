import { describe, it, expect } from 'vitest';
import { split, NameParseError } from '../../src/index.js';
import { OrderVerdict } from '../../src/enums.js';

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

  it('resolves a plain standard-capitalised Latin given + family as given-first by default', () => {
    // No family-first signal (CJK/VN/particle/native) and standard capitalisation: the common
    // Western shape, resolved given-first even when neither token is in the lexicon.
    const r = split('Zorbi Qlunk');
    expect(r.orderVerdict).toBe(OrderVerdict.GivenFirst);
    expect(r.given).toBe('Zorbi');
    expect(r.family).toBe('Qlunk');
  });

  it('uses a family-first locale hint when given', () => {
    const r = split('Park Chan Wook', { locale: 'ko' });
    expect(r.family).toBe('Park');
    expect(r.orderVerdict).toBe(OrderVerdict.FamilyFirst);
    expect(r.localeUsed).toBe('ko');
  });

  it('does NOT silently flip a Western name whose first token collides with a CJK/Vietnamese surname', () => {
    // "lee"/"do" are romanised CJK/Vietnamese surnames, but the last token is a known
    // Western surname, so these must read given-first, never family-first "Lee"/"Do".
    const lee = split('Lee Smith');
    expect(lee.family).toBe('Smith');
    expect(lee.given).toBe('Lee');
    expect(lee.orderVerdict).toBe(OrderVerdict.GivenFirst);
    const doe = split('Do Smith');
    expect(doe.family).toBe('Smith');
    expect(doe.orderVerdict).toBe(OrderVerdict.GivenFirst);
  });

  it('bare-ASCII Vietnamese surname with a Western last token does not resolve family-first', () => {
    const r = split('Le Ann Rimes');
    expect(r.family).not.toBe('Le');
    expect(r.orderVerdict).not.toBe(OrderVerdict.FamilyFirst);
  });

  it('does NOT resolve family-first for a collision surname whose trailing token is outside the lexicon', () => {
    // "Lee"/"Tan"/"Ng" are romanised East-Asian surnames that also occur as Western names;
    // with an unknown trailing token the order is genuinely ambiguous and must be flagged,
    // never silently resolved family-first.
    for (const input of ['Lee Harvey', 'Tan Mortensen', 'Ng Fournier']) {
      const r = split(input);
      expect(r.orderVerdict, `${input} must not resolve`).toBe(OrderVerdict.Ambiguous);
      expect(r.candidates, `${input} should carry candidates`).toBeTruthy();
    }
  });

  it('still resolves a DISTINCTIVE East-Asian surname family-first without a locale', () => {
    for (const input of ['Mao Zedong', 'Xi Jinping', 'Yao Ming']) {
      expect(split(input).orderVerdict, input).toBe(OrderVerdict.FamilyFirst);
    }
  });

  it('flags an UNKNOWN devotional-given particle case as ambiguous, not resolved-wrong', () => {
    // "do Rosário" is not in the compound-given lexicon, so the particle path still can't tell
    // "Maria do Rosário | Fernandes" from "Maria | do Rosário Fernandes" — flagged, not guessed.
    const r = split('Maria do Rosário Fernandes');
    expect(r.orderVerdict).toBe(OrderVerdict.Ambiguous);
  });

  it('keeps a stacked honorific before a "Family, Given" comma as prefix, not middle', () => {
    const r = split('Dr. Smith, John');
    expect(r.prefix).toBe('Dr.');
    expect(r.given).toBe('John');
    expect(r.family).toBe('Smith');
    expect(r.middle).toBeUndefined();
  });

  it('segments traditional-Han family-first', () => {
    const r = split('習近平');
    expect(r.family).toBe('習');
    expect(r.given).toBe('近平');
    expect(r.orderVerdict).toBe(OrderVerdict.FamilyFirst);
    const liu = split('劉德華');
    expect(liu.family).toBe('劉');
    expect(liu.given).toBe('德華');
  });

  it('segments a space-less Hangul name family-first', () => {
    const r = split('박지성');
    expect(r.family).toBe('박');
    expect(r.given).toBe('지성');
    expect(r.orderVerdict).toBe(OrderVerdict.FamilyFirst);
  });

  it('handles a native-script surname written with a space', () => {
    const r = split('王 小明');
    expect(r.family).toBe('王');
    expect(r.given).toBe('小明');
    expect(r.orderVerdict).toBe(OrderVerdict.FamilyFirst);
  });

  it('returns a surname-only Han compound as a mononym, not an empty given', () => {
    const r = split('欧阳');
    expect(r.given).toBe('欧阳');
    expect(r.given).not.toBe('');
  });

  it('parses "Family, Given" comma order without leaking punctuation', () => {
    const r = split('Smith, John');
    expect(r.given).toBe('John');
    expect(r.family).toBe('Smith');
    for (const v of [r.given, r.family, r.middle, r.prefix, r.suffix, r.other]) {
      if (v) expect(v).not.toContain(',');
    }
  });

  it('parses a trailing comma-suffix', () => {
    const r = split('John Smith, Jr.');
    expect(r.given).toBe('John');
    expect(r.family).toBe('Smith');
    expect(r.suffix).toBe('Jr.');
  });

  it('honours a region-tagged family-first locale (zh-SG, ko-KR)', () => {
    const sg = split('Lim Wei Ming', { locale: 'zh-SG' });
    expect(sg.family).toBe('Lim');
    expect(sg.orderVerdict).toBe(OrderVerdict.FamilyFirst);
    const kr = split('Park Chan Wook', { locale: 'ko-KR' });
    expect(kr.family).toBe('Park');
    expect(kr.orderVerdict).toBe(OrderVerdict.FamilyFirst);
  });

  it('binds a leading surname particle to the family (van Gogh, de la Cruz)', () => {
    expect(split('Vincent van Gogh').family).toBe('van Gogh');
    const cruz = split('de la Cruz');
    expect(cruz.family).toBe('de la Cruz');
  });

  it('resolves UNACCENTED Vietnamese family-first (regression), does not read van as a Dutch particle', () => {
    const r = split('Nguyen Van An');
    expect(r.family).toBe('Nguyen');
    expect(r.given).toBe('An');
    expect(r.middle).toBe('Van');
    expect(r.orderVerdict).toBe(OrderVerdict.FamilyFirst);
    const p = split('Pham Van Dong');
    expect(p.family).toBe('Pham');
    expect(p.given).toBe('Dong');
  });

  it('a leading particle + single token keeps the given populated, never null (regression)', () => {
    for (const input of ['Van Morrison', 'Del Shannon', 'Du Fu', 'Da Vinci']) {
      const r = split(input);
      expect(r.given, `${input} given must be populated`).not.toBeNull();
      expect(r.given).toBe(input.split(' ')[0]);
      expect(r.family).toBe(input.split(' ')[1]);
    }
  });

  it('does not turn an unknown trailing comma credential into the given name (regression)', () => {
    const r = split('John Smith, MBA');
    expect(r.given).toBe('John');
    expect(r.family).toBe('Smith');
    expect(r.suffix).toBe('MBA');
    const cpa = split('Jane Doe, CPA');
    expect(cpa.given).toBe('Jane');
    expect(cpa.family).toBe('Doe');
  });

  it('reorders "Family, Given" with a MULTI-token family (regression)', () => {
    const berg = split('van der Berg, Jan');
    expect(berg.given).toBe('Jan');
    expect(berg.family).toBe('van der Berg');
    const gm = split('García Márquez, Gabriel');
    expect(gm.given).toBe('Gabriel');
    expect(gm.family).toBe('García Márquez');
    const silva = split('da Silva, José');
    expect(silva.given).toBe('José');
    expect(silva.family).toBe('da Silva');
  });

  it('does NOT promote an unrecognised trailing comma segment to the given (regression)', () => {
    // "Acme" is not a plausible given and "Jane Doe" already reads as a full name → the
    // trailing segment goes to `other`, the given comes from the main segment, flagged ambiguous.
    const r = split('Jane Doe, Acme');
    expect(r.given).toBe('Jane');
    expect(r.family).toBe('Doe');
    expect(r.given).not.toBe('Acme');
    expect(r.other).toBe('Acme');
    expect(r.orderVerdict).toBe(OrderVerdict.Ambiguous);
    // A genuine "Family, Given" must still reorder.
    const smith = split('Smith, John');
    expect(smith.given).toBe('John');
    expect(smith.family).toBe('Smith');
  });

  it('reorders "Family, Given, Suffix" keeping the suffix out of the given (regression)', () => {
    const r = split('Smith, John, Jr.');
    expect(r.given).toBe('John');
    expect(r.family).toBe('Smith');
    expect(r.suffix).toBe('Jr.');
    const r2 = split('Smith Jr., John');
    expect(r2.given).toBe('John');
    expect(r2.family).toBe('Smith');
    expect(r2.suffix).toBe('Jr.');
  });

  it('does NOT strip a bare post-nominal credential that is also a real surname (regression)', () => {
    const mba = split('Léon Mba');
    expect(mba.given).toBe('Léon');
    expect(mba.family).toBe('Mba');
    expect(mba.suffix).toBeUndefined();
    const rn = split('Jane Rn');
    expect(rn.given).toBe('Jane');
    expect(rn.family).toBe('Rn');
    expect(rn.suffix).toBeUndefined();
  });

  it('never returns a resolved verdict with a null given for a bare leading particle (regression)', () => {
    // van Gogh / de Souza / von Trapp: binding the particle would null the given — forbidden.
    // Keep the given populated and flag ambiguous; never resolved-with-null-given.
    for (const input of ['van Gogh', 'de Souza', 'von Trapp']) {
      const r = split(input);
      expect(r.given, `${input} given must be populated`).not.toBeNull();
      expect(r.given).toBe(input.split(' ')[0]);
      expect(r.family).toBe(input.split(' ')[1]);
      expect(r.orderVerdict, `${input} must not be resolved given_first`).toBe(OrderVerdict.Ambiguous);
    }
  });

  it('keeps "Vincent van Gogh" (given present) binding the particle to the family', () => {
    const r = split('Vincent van Gogh');
    expect(r.given).toBe('Vincent');
    expect(r.family).toBe('van Gogh');
  });

  it('honours an explicit given-first locale over the Vietnamese reading (regression)', () => {
    // No locale → VN family-first (family Nguyen). Explicit en → given-first, "Van" is a
    // middle/given name, not a Dutch particle.
    const noLocale = split('Nguyen Van An');
    expect(noLocale.family).toBe('Nguyen');
    const en = split('Nguyen Van An', { locale: 'en' });
    expect(en.family).toBe('An'); // was wrongly "Van An" (VN particle leak)
    expect(en.given).toBe('Nguyen');
    expect(en.middle).toBe('Van');
    expect(en.orderVerdict).toBe(OrderVerdict.GivenFirst);
  });

  it('segments a two-syllable compound Korean surname', () => {
    const r = split('남궁민수');
    expect(r.family).toBe('남궁');
    expect(r.given).toBe('민수');
    expect(r.orderVerdict).toBe(OrderVerdict.FamilyFirst);
  });

  it('flags an unsegmentable single native-script token as ambiguous, not a confident mononym', () => {
    const r = split('王'); // bare single Han char — family/given boundary undetermined
    expect(r.orderVerdict).toBe(OrderVerdict.Ambiguous);
    expect(r.given).toBe('王');
  });

  it('labels the swapped ambiguous candidate neutrally (not "family-first reading")', () => {
    const r = split('Li Na'); // family-first-leaning collision → ambiguous
    expect(r.orderVerdict).toBe(OrderVerdict.Ambiguous);
    expect(r.candidates?.[1]?.reason).not.toMatch(/family-first/);
  });

  it('throws on empty / whitespace input', () => {
    expect(() => split('')).toThrow(NameParseError);
    expect(() => split('   ')).toThrow(NameParseError);
  });

  it('binds an Abd theophoric compound as one given, not given + surname', () => {
    const r = split('Abdul Rahman'); // ʿAbd al-Rahman = one given, no inherited surname
    expect(r.given).toBe('Abdul Rahman');
    expect(r.family).toBeNull();
    expect(r.orderVerdict).toBe(OrderVerdict.GivenFirst);
  });

  it('keeps the compound given and treats the trailing token as the family', () => {
    const r = split('Abdel Fattah el-Sisi'); // was dropping "Fattah"
    expect(r.given).toBe('Abdel Fattah');
    expect(r.family).toBe('el-Sisi');
  });

  it('binds the separate-article and Arabic-script theophoric forms', () => {
    expect(split('Abd al-Aziz').given).toBe('Abd al-Aziz');
    expect(split('Abd al-Aziz').family).toBeNull();
    const ar = split('عبد الرحمن');
    expect(ar.given).toBe('عبد الرحمن');
    expect(ar.family).toBeNull();
  });

  it('does not bind "Abdul" when the next token is not a divine attribute', () => {
    const r = split('Abdul Khan'); // Khan is a surname, not an attribute → Western default
    expect(r.given).toBe('Abdul');
    expect(r.family).toBe('Khan');
  });

  it('resolves a regnal name with a trailing Roman numeral (given + ordinal, no surname)', () => {
    const r = split('Henry VIII');
    expect(r.given).toBe('Henry');
    expect(r.family).toBeNull();
    expect(r.suffix).toBe('VIII');
    expect(r.orderVerdict).toBe(OrderVerdict.GivenFirst);
  });

  it('keeps a generational Roman-numeral suffix after a real surname', () => {
    const r = split('John Smith III'); // III is a suffix, Smith stays the family
    expect(r.given).toBe('John');
    expect(r.family).toBe('Smith');
    expect(r.suffix).toBe('III');
  });

  it('binds a compound given so a double-given + double-surname splits correctly', () => {
    const r = split('José Luis Rodríguez Zapatero');
    expect(r.given).toBe('José Luis');
    expect(r.family).toBe('Rodríguez Zapatero');
    expect(r.orderVerdict).toBe(OrderVerdict.GivenFirst);
  });

  it('binds a Portuguese devotional compound given over the surname-particle path', () => {
    const r = split('Maria do Carmo Fernandes');
    expect(r.given).toBe('Maria do Carmo');
    expect(r.family).toBe('Fernandes');
  });

  it('treats a Portuguese/Brazilian generational word as a suffix, not the family', () => {
    const r = split('José Silva Filho');
    expect(r.given).toBe('José');
    expect(r.family).toBe('Silva');
    expect(r.suffix).toBe('Filho');
  });

  it('routes a nickname to other, not middle (both quote and parenthesis styles)', () => {
    const q = split('Dwayne "The Rock" Johnson');
    expect(q.given).toBe('Dwayne');
    expect(q.family).toBe('Johnson');
    expect(q.middle).toBeUndefined();
    expect(q.other).toBe('"The Rock"');

    const p = split('William (Bill) Clinton');
    expect(p.given).toBe('William');
    expect(p.family).toBe('Clinton');
    expect(p.middle).toBeUndefined();
    expect(p.other).toBe('(Bill)');
  });

  it('resolves an Arabic-script nisba surname (yaa suffix) but leaves an epithet ambiguous', () => {
    const nisba = split('محمد الفارسي'); // al-Fārisī → surname
    expect(nisba.given).toBe('محمد');
    expect(nisba.family).toBe('الفارسي');
    expect(nisba.orderVerdict).toBe(OrderVerdict.GivenFirst);

    const epithet = split('فاطمة الزهراء'); // al-Zahrāʾ → NOT a nisba; honestly ambiguous, not wrong
    expect(epithet.orderVerdict).toBe(OrderVerdict.Ambiguous);
  });

  it('flips a leading distinctive Hungarian surname to family-first (markerless)', () => {
    const r = split('Nagy László');
    expect(r.family).toBe('Nagy');
    expect(r.given).toBe('László');
    expect(r.orderVerdict).toBe(OrderVerdict.FamilyFirst);
    // A Hungarian surname in trailing position already resolves given-first by default.
    expect(split('László Nagy').family).toBe('Nagy');
    // An excluded English-overlap token is NOT flipped (stays Western default).
    const k = split('Simon Nagy');
    expect(k.given).toBe('Simon');
  });
});
