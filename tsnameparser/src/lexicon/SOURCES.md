# Lexicon sources & maintenance

Each data file is versioned (`version` field) independently of the engine. Maintenance is
an **add-only data edit** — no engine change — followed by re-running the corpus + round-trip
tests. Record the exact source, version, licence and review date for any dataset **before**
adding it.

The lists in this initial cut are **seed/canary entries** sufficient to drive the 57-case
benchmark corpus and the common high-frequency surnames per origin. They are illustrative,
not an authoritative census. Before production use, replace/extend from redistributable,
versioned primary sources only:

| File | Intended primary source | Licence note |
|------|--------------------------|--------------|
| `surnames.zh.json` | 百家家 / 百家姓 common-surname list + standard pinyin; CJK diaspora romanisations (Hokkien/Cantonese) | public reference; confirm romanisation table licence |
| `surnames.ja.json` | Japanese common-surname frequency list (kanji + Hepburn romaji) | confirm source licence |
| `surnames.vi.json` | Vietnamese surname distribution (accented + unaccented) | public reference |
| `surnames.ko.json` | Korean surname list (Hangul + Revised Romanisation) | public reference |
| `surnames.western.json` | US Census / SSA (public domain), UK ONS, Stats NZ | US Census public domain; others per licence |
| `surnames.iberian.json` | INE (Spain) / government surname-frequency lists | confirm redistribution terms |
| `given.western.json` | SSA given-name data (public domain) | public domain |
| `particles.json` | hand-curated from naming-convention references; tagged by behaviour | n/a (facts) |
| `honorifics.json` | hand-curated | n/a (facts) |

**Not a confidence score:** no file stores a frequency/probability that the engine reads as
a signal. If a rank is ever added it is curation metadata only and must be explicitly labelled
as non-signal.

Open sourcing questions are tracked in `../../DESIGN.md` §11 (OQ3: which datasets are
redistributable; who owns per-tradition cultural review).
