# Fixture provenance

`names.json` is a **frozen copy** of the name-split benchmark corpus:

- Source: `/home/chris/src/saas-stack/saas-people-records/name-split-benchmark/names.json`
- Copied: 2026-12-26 (run date), expanded to 100 cases.
- 100 cases, each labelled `p80` (common, resolvable — 43 cases) or `edge` (57 cases).

Do not reach across repos at test time — this copy is the single fixture. Re-sync is a
manual, reviewed step (see DESIGN.md §11 OQ5). The scorer in `split.corpus.test.ts` mirrors
the benchmark's `run.mjs` scoring (NFC + lowercase; `expected.family === null` requires an
empty/null family; multi-token family matches in full; scored on given AND family together)
so results stay comparable to the published baselines (parse-full-name 26%, humanparser 35%,
nameparser 42%).
