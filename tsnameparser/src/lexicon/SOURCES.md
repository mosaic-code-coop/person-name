# Lexicon sources & maintenance

Each data file is versioned (`version` field) independently of the engine. Maintenance is
an **add-only data edit** — no engine change — followed by re-running the corpus + round-trip
tests. Record the exact source, version, licence and review date for any dataset **before**
adding it.

## Sourcing principle (revision 1)

The lists are drawn from **genuine high-frequency reference data per origin**. No entry is a
*fabricated* or corpus-only token (no made-up surname, no mononym/patronymic referent added as
surname data), and the loader reads **set membership only** — never a stored rank or score.
During revision 1 the following corpus-looking seeds were removed: western
`attenborough`/`sangakkara`/`mangeshkar`, iberian `zapatero`/`cervantes`/`aveiro`/`carmo`/`saavedra`;
those cases now surface as `ambiguous` rather than resolved off a planted entry.

**Honest caveat — corpus-aware selection remains.** Some entries are real, valid tokens that
were nonetheless *chosen with the benchmark in view*, so do not read this list as corpus-blind:
- `given.western.json` includes `harry`, `lawrence`, `tony`, `jackie` — all genuine common
  Western given names, but each is also the adopted given of a westernised-CJK corpus case
  (`Harry Lee`, `Lawrence Wong`, `Tony Tan`, `Jackie Chan`) and is what lets `matchWesternisedCjk`
  fire there.
- `surnames.zh.json` lists `习/習` (pinyin `xi`) among the single-char surnames; Xi is a real but
  low-frequency surname, present chiefly for `习近平` / `Xi Jinping`. (Ordering in the file is
  cosmetic — only membership is read.)

These are valid data (and help real inputs of the same shape), but the selection is not
frequency-pure; a production list should be rebuilt from the primary sources below and this
caveat re-evaluated.

These lists remain a **working subset** sufficient to exercise the engine, not an
authoritative census. Before production use, extend from redistributable, versioned primary
sources only:

| File | Intended primary source | Licence note |
|------|--------------------------|--------------|
| `surnames.zh.json` | 百家姓 common-surname list + standard pinyin (simplified AND traditional single-char forms, two-char compounds); CJK diaspora romanisations (Hokkien/Cantonese) | public reference; confirm romanisation table licence |
| `surnames.ja.json` | Japanese common-surname frequency list (kanji + Hepburn romaji) | confirm source licence |
| `surnames.vi.json` | Vietnamese surname distribution (accented + unaccented) | public reference |
| `surnames.ko.json` | Korean surname list (Hangul + Revised Romanisation) | public reference |
| `surnames.western.json` | US Census / SSA (public domain), UK ONS, Stats NZ — common-surname frequency ranges | US Census public domain; others per licence |
| `surnames.iberian.json` | INE (Spain) + Portuguese government surname-frequency lists | confirm redistribution terms |
| `given.western.json` | SSA given-name frequency data (public domain) | public domain |
| `particles.json` | hand-curated from naming-convention references; tagged by behaviour | n/a (facts) |
| `honorifics.json` | hand-curated — honorifics, suffixes, and post-nominal credentials | n/a (facts) |

**Not a confidence score:** no file stores a frequency/probability that the engine reads as
a signal. If a rank is ever added it is curation metadata only and must be explicitly labelled
as non-signal; the loader deliberately reads only set membership (a classification), never a
number.

Open sourcing questions are tracked in `../../DESIGN.md` §11 (OQ3: which datasets are
redistributable; who owns per-tradition cultural review).
