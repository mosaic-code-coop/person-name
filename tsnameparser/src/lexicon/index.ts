/**
 * Typed lexicon loader. JSON data is compiled once into Set/Map indices shared by
 * split and compose. Lookups return a classification (a boolean/category) and never a
 * number: frequency/rank are curation metadata only and are deliberately not loaded here.
 */
import zh from './data/surnames.zh.json';
import ja from './data/surnames.ja.json';
import vi from './data/surnames.vi.json';
import ko from './data/surnames.ko.json';
import western from './data/surnames.western.json';
import iberian from './data/surnames.iberian.json';
import givenWestern from './data/given.western.json';
import particles from './data/particles.json';
import honorifics from './data/honorifics.json';

export type SurnameOrigin = 'zh' | 'ja' | 'vi' | 'ko' | 'western' | 'iberian';

export interface Lexicon {
  cjkRomanized: ReadonlySet<string>;
  jaRomaji: ReadonlySet<string>;
  viSurnames: ReadonlySet<string>;
  viMiddleMarkers: ReadonlySet<string>;
  koRomanized: ReadonlySet<string>;
  westernSurnames: ReadonlySet<string>;
  iberianSurnames: ReadonlySet<string>;
  anySurnameRomanized: ReadonlySet<string>;
  givenWestern: ReadonlySet<string>;
  /** Han single-character surnames (segmentation). */
  han1: ReadonlySet<string>;
  /** Han two-character surnames (zh compound + ja kanji). */
  han2: ReadonlySet<string>;
  surnameParticles: ReadonlySet<string>;
  patronymicMarkers: ReadonlySet<string>;
  twoSurnameLocales: ReadonlySet<string>;
  honorifics: ReadonlySet<string>;
  suffixes: ReadonlySet<string>;
}

const set = (xs: readonly string[]): ReadonlySet<string> => new Set(xs.map((x) => x.normalize('NFC').toLowerCase()));

const cjkRomanized = set(zh.pinyin);
const jaRomaji = set(ja.romaji);
const viSurnames = set(vi.surnames);
const koRomanized = set(ko.romanized);
const westernSurnames = set(western.surnames);
const iberianSurnames = set(iberian.surnames);

export const lexicon: Lexicon = {
  cjkRomanized,
  jaRomaji,
  viSurnames,
  viMiddleMarkers: set(vi.middleMarkers),
  koRomanized,
  westernSurnames,
  iberianSurnames,
  anySurnameRomanized: new Set<string>([
    ...cjkRomanized,
    ...jaRomaji,
    ...viSurnames,
    ...koRomanized,
    ...westernSurnames,
    ...iberianSurnames,
  ]),
  givenWestern: set(givenWestern.given),
  han1: new Set<string>(zh.han1),
  han2: new Set<string>([...zh.han2, ...ja.kanji2]),
  surnameParticles: set(particles.surname_particles),
  patronymicMarkers: new Set<string>(particles.patronymic_markers.map((x) => x.normalize('NFC').toLowerCase())),
  twoSurnameLocales: set(particles.two_surname_locales),
  honorifics: set(honorifics.honorifics),
  suffixes: set(honorifics.suffixes),
};
