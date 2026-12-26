/**
 * Typed lexicon loader. JSON data is compiled once into Set indices shared by split and
 * compose. Lookups return a classification (a boolean/category) and never a number:
 * frequency/rank are curation metadata only and are deliberately not loaded here.
 */
import { foldKey } from '../normalize.js';
import zh from './data/surnames.zh.json' with { type: 'json' };
import ja from './data/surnames.ja.json' with { type: 'json' };
import vi from './data/surnames.vi.json' with { type: 'json' };
import ko from './data/surnames.ko.json' with { type: 'json' };
import western from './data/surnames.western.json' with { type: 'json' };
import iberian from './data/surnames.iberian.json' with { type: 'json' };
import givenWestern from './data/given.western.json' with { type: 'json' };
import particles from './data/particles.json' with { type: 'json' };
import honorifics from './data/honorifics.json' with { type: 'json' };
import theophoric from './data/theophoric.json' with { type: 'json' };
import compoundGivenData from './data/compound-given.json' with { type: 'json' };
import hungarian from './data/surnames.hungarian.json' with { type: 'json' };

export interface Lexicon {
  cjkRomanized: ReadonlySet<string>;
  viSurnames: ReadonlySet<string>;
  viMiddleMarkers: ReadonlySet<string>;
  westernSurnames: ReadonlySet<string>;
  iberianSurnames: ReadonlySet<string>;
  /** Union of the romanised East-Asian surname sets (zh pinyin + ja romaji + ko). */
  eastAsianSurnameRomanized: ReadonlySet<string>;
  /** Union of all romanised (Latin-script) surnames across origins. */
  anySurnameRomanized: ReadonlySet<string>;
  givenWestern: ReadonlySet<string>;
  /** Han single-character surnames (simplified + traditional), for segmentation. */
  han1: ReadonlySet<string>;
  /** Han two-character compound surnames (zh compound + ja kanji). */
  han2: ReadonlySet<string>;
  /** Hangul single-syllable surnames, for segmentation. */
  hangul1: ReadonlySet<string>;
  /** Hangul two-syllable compound surnames (남궁, 선우, …). */
  hangul2: ReadonlySet<string>;
  surnameParticles: ReadonlySet<string>;
  patronymicMarkers: ReadonlySet<string>;
  /** "Abd"/"Abdul"/"Abdel"/عبد theophoric prefix elements (servant-of compound givens). */
  abdPrefixes: ReadonlySet<string>;
  /** Divine attributes that follow the Abd element in a compound given ("Rahman", "Aziz", …). */
  divineAttributes: ReadonlySet<string>;
  /** Conventional multi-token given names ("josé luis", "maria do carmo"), joined-key form. */
  compoundGiven: ReadonlySet<string>;
  /** Distinctive, collision-excluded Hungarian surnames, for markerless family-first detection. */
  hungarianSurnames: ReadonlySet<string>;
  honorifics: ReadonlySet<string>;
  /** Generational/academic suffixes safe to peel from a bare token ("Jr.", "III", "PhD"). */
  suffixes: ReadonlySet<string>;
  /** Post-nominal credentials ("MBA", "RN", …) — only peeled after a comma, never bare, as
   * many are also real surnames ("Mba", "Rn"). */
  credentials: ReadonlySet<string>;
}

const set = (xs: readonly string[]): ReadonlySet<string> => new Set(xs.map(foldKey));

const cjkRomanized = set(zh.pinyin);
const jaRomaji = set(ja.romaji);
const viSurnames = set(vi.surnames);
const koRomanized = set(ko.romanized);
const westernSurnames = set(western.surnames);
const iberianSurnames = set(iberian.surnames);

export const lexicon: Lexicon = {
  cjkRomanized,
  viSurnames,
  viMiddleMarkers: set(vi.middleMarkers),
  westernSurnames,
  iberianSurnames,
  eastAsianSurnameRomanized: new Set<string>([...cjkRomanized, ...jaRomaji, ...koRomanized]),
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
  hangul1: new Set<string>(ko.hangul),
  hangul2: new Set<string>(ko.hangul2),
  surnameParticles: set(particles.surname_particles),
  patronymicMarkers: set(particles.patronymic_markers),
  abdPrefixes: set(theophoric.abd_prefixes),
  divineAttributes: set(theophoric.divine_attributes),
  compoundGiven: set(compoundGivenData.compound_given),
  hungarianSurnames: set(hungarian.surnames),
  honorifics: set(honorifics.honorifics),
  suffixes: set(honorifics.suffixes),
  credentials: set(honorifics.credentials),
};
