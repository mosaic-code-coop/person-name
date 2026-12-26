# Lexicon sources & maintenance

Each data file is versioned (`version` field) independently of the engine. Maintenance is
an **add-only data edit** — no engine change — followed by re-running the corpus + round-trip
tests. Record the exact source, version, licence and review date for any dataset **before**
adding it.

## Sourcing principle (revision 1)

The lists are drawn from **genuine high-frequency reference data per origin**, not from the
benchmark corpus. Entries are **not** planted to make specific corpus cases pass: a real
frequency list may incidentally contain a name that also appears in the corpus (e.g.
`garcía`, `márquez`), but corpus-specific given names, mononyms, patronymic referents and
low-frequency surnames are **not** added as surname data. During revision 1 the following
corpus-looking seeds were removed: western `attenborough`/`sangakkara`/`mangeshkar`, iberian
`zapatero`/`cervantes`/`aveiro`/`carmo`/`saavedra`. The corpus cases that relied on those
entries now surface as `ambiguous` (their given/family split is still produced and flagged),
rather than being scored as resolved-correct off a planted entry.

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
