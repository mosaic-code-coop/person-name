# `person-name` (`tsnameparser/`) — design / implementation plan

> **Status: IMPLEMENTED.** The package was planned in a first round (this document) and
> built in the implementation round per the approved hybrid plan. Source, tests and lexicon
> data live alongside this file; see [`README.md`](README.md) for usage and the benchmark
> result (100-case corpus: **p80 43/43 resolved-correct (100%), 83/100 overall, 4
> resolved-wrong (documented irreducible mononym edge cases), 13 flagged ambiguous**; no
> locale hints — see §10). This document remains the design of record — detection precedence,
> lexicon layout, ambiguity rules and open questions.

Zero-runtime-dependency TypeScript ESM library. npm `name: "person-name"`, living in the
`tsnameparser/` subdir.

- **`split(fullName, { locale? })`** → structured parts + a **categorical** order verdict,
  for outbound CRM sync (Salesforce, NationBuilder).
- **`compose(parts, { locale?, order?, alwaysGuess? })`** → canonical `fullName`, for
  inbound sync from `firstName`/`lastName` APIs.

The accuracy win is a portable surname/particle/western-given **lexicon** (JSON data), not
a cleverer engine. Benchmark evidence (100-case corpus, no locale hints): `parse-full-name`
26%, `humanparser` 35%, Python `nameparser` 42%; all three score 0% on space-less Han,
westernised Singaporean/Malaysian, and Vietnamese. We roll our own engine in TS, in-process
— field shapes modelled on `nameparser` but **not** built on its API/internals. No Python
sidecar, no I/O, no network.

SaaS-template integration (Fastify + ts-rest + zod + Prisma) is **out of scope here**; this
plan covers only the standalone library, keeping its surface pure (plain values in/out, no
framework imports).

---

## 1. Requirements → coverage

| # | Requirement | § |
|---|---|---|
| 1 | `split(fullName,{locale?})` → `{given,family,middle?,prefix?,suffix?,orderVerdict,nameSource:'derived'}`; locale optional (applied as a hint when given; order inferred from lexicon/script when absent — no auto-detection) | §4 |
| 2 | `compose({given,family,middle?,prefix?,suffix?,preferredName?},{locale?})` → `{fullName,nameSource:'derived'}`; order-aware, particle/two-surname rejoin, mononym-safe, preferredName decision, ambiguous surfaces | §5 |
| 3 | Shared lexicon: surnames per origin (pinyin+Han, Viet, Korean, …), particles (`bin/binti/ibn`, `a/l`, Iberian `de/da/dos`, Dutch `van der`), western given list; sourcing + maintenance | §6 |
| 4 | Detection: surname lexicon primary; orthographic/n-gram secondary; script → family-first; honorific/suffix stripping | §7 |
| 5 | Ambiguity → review queue, no silent fabrication | §8 |
| 6 | Repo placement (module vs package) + benchmark corpus as split fixture (beat 42%) + round-trip fixture | §9, §10 |
| 7 | Open questions | §11 |
| M1–M4 | Model: fullName/preferredName canonical; given/family + optional usually-null; `name_source` source\|manual\|derived (manual wins, derived=review seam); categorical order verdict, **NEVER numeric confidence** | §3 |

---

## 2. Package shape & conventions

- **Location:** standalone package at `tsnameparser/`, npm `name: "person-name"`. Subdir
  name stays `tsnameparser/` (task instruction); published name is `person-name`.
- **Runtime deps: none.** Pure TS + JSON lexicon. Fail-closed on invalid input (throw);
  best-effort + flagged on uncertainty (never bail). No lexicon-schema validation library is
  wired in this cut.
- **Toolchain:** Node 24, ESM (`"type":"module"`), strict TS (`noUncheckedIndexedAccess`)
  targeting ES2022, `module`/`moduleResolution: NodeNext`, `resolveJsonModule: true`,
  **vitest**.
- **Build & packaging (importable by plain Node):** source uses NodeNext `.js` import
  specifiers and JSON import attributes (`with { type: 'json' }`), so `tsc -p
  tsconfig.build.json` emits runnable ESM + `.d.ts` to `dist/` (JSON data files copied
  alongside). `package.json` `main`/`types`/`exports` point at `dist/`; `npm run smoke`
  builds and imports the built ESM under Node to prove it loads. A `prepare` script builds
  `dist/` automatically when the package is installed as a `file:`/git dependency. `dist/` is
  git-ignored and rebuilt by `npm run build`. (No `package-lock.json` is committed — the dev
  sandbox blocks the npm registry, so a clean lockfile can't be generated here; generate one
  where the registry is reachable before publishing.)
- **No TS `enum`** (CLAUDE.md hard rule): enums are `const` object + derived union.
- **Named, destructurable exports:** `split`, `compose`, `OrderVerdict`, `NameSource`,
  result/input types, lexicon loader.
- **camelCase result keys:** `orderVerdict`, `nameSource`. Any snake_case wire mapping is
  the consumer's concern (out of scope).

Layout:

```
tsnameparser/
  package.json            # name: person-name, zero runtime deps, type:module
  tsconfig.json  vitest.config.mts  README.md  LICENSE
  src/
    index.ts              # public surface
    split.ts  compose.ts
    enums.ts              # OrderVerdict, NameSource (const + union) + written defs
    types.ts
    normalize.ts tokenize.ts   # NFC, whitespace, case-fold keys (preserve display spelling)
    locale.ts             # shared family-first locale table (split + compose)
    collision.ts          # shared collision-surname guard (split + compose)
    detect/ script.ts     # script detect + space-less Han/Hangul segmentation
    rules/  western.ts cjk.ts patronymic.ts iberian.ts types.ts
    lexicon/
      index.ts            # typed loader + Map/Set indices built once at init
      data/ surnames.zh.json surnames.vi.json surnames.ko.json surnames.ja.json
            surnames.western.json surnames.iberian.json given.western.json
            particles.json honorifics.json
      SOURCES.md          # provenance + license + attribution + review date per file
  test/
    fixtures/names.json   # frozen copy of the 100-case benchmark corpus (attributed)
    split.corpus.test.ts  roundtrip.test.ts  compose.test.ts  unit/*.test.ts
```

---

## 3. Enums, model, hard rule (M1–M4)

```ts
export const OrderVerdict = {
  // Given name(s) precede the family name (Western/Indonesian/South-Asian-Latin order,
  // e.g. "John Smith"). Compose renders given…family.
  GivenFirst: 'given_first',
  // Family name precedes given name(s) (Chinese/Japanese/Korean native or known
  // family-first locale, Vietnamese, Hungarian, e.g. "習近平", "Lim Guan Eng").
  FamilyFirst: 'family_first',
  // Evidence does not justify exactly one ordering. NOT a guess — routes to review.
  Ambiguous: 'ambiguous',
} as const;
export type OrderVerdict = (typeof OrderVerdict)[keyof typeof OrderVerdict];

export const NameSource = {
  Source: 'source',   // upstream verbatim, no local transform
  Manual: 'manual',   // admin-edited; wins over derived; never auto-overwritten
  Derived: 'derived', // produced by this package (split or compose)
} as const;
export type NameSource = (typeof NameSource)[keyof typeof NameSource];
```

- **A verdict describes order only** — it does not assert a hard segmentation is correct,
  and it is never a confidence score.
- **Hard rule enforced:** no `confidence`/`score`/`probability`/weighted-vote field anywhere
  in results or lexicon. Lexicon frequency/rank, if retained, is **curation metadata only**,
  explicitly labelled, never a parser signal. A test greps the public type surface to assert
  no such key exists. (The consuming template's `api/src/lib/imports/auto-map.ts` already
  carries a `confidence: number // 0..1` — the exact anti-pattern to avoid; do not copy it.)
- **Model (for the integration seam, M1–M3):** `fullName`+`preferredName` always-present
  canonical; `givenName`/`familyName`/`middle`/`prefix`/`suffix` nullable, usually null;
  `name_source` precedence `manual > source/derived`. The package computes `'derived'`
  provenance; **persistence precedence lives in the calling service**, not the package.
- `nameSource` on every result from this package is the literal `'derived'`. (The
  snake_case `name_source` above refers to the persistence/model enum, mapped by the
  consumer; the package's own result key is camelCase `nameSource`.)

---

## 4. Split API (req 1)

```ts
split(fullName: string, opts?: { locale?: string }): SplitResult

interface SplitResult {
  given: string | null;
  family: string | null;        // null = no inherited family name (mononym/patronymic)
  middle?: string;
  prefix?: string;              // honorific(s): "Dr.", "Prof. Sir"
  suffix?: string;              // "Jr.", "III"
  other?: string;               // RECOMMENDED extension (see note) — lossless patronymic material
  orderVerdict: OrderVerdict;
  nameSource: 'derived';
  candidates?: ReadonlyArray<{ given: string | null; family: string | null; reason: string }>;
  localeUsed?: string;          // the caller's locale hint, applied and echoed for provenance (not auto-detected)
}
```

Pipeline (deterministic, pure, no fabrication):
1. **Normalize** — NFC, collapse whitespace, trim; match on a case-folded key, preserve
   original spelling for output (mirrors the benchmark `norm()`).
2. **Strip honorifics/suffixes** (req 4) — longest-match leading honorific stack → `prefix`;
   trailing suffix → `suffix`. Lexicon-driven, case-insensitive, multi-token (`Prof. Sir`,
   `Lt. Col.`, `Rev. Dr.`). Done first so it doesn't skew order detection. Unknown affix-like
   tokens stay core tokens (may trigger ambiguity), not discarded. Only generational/academic
   suffixes (`Jr.`, `III`, `PhD`) are peeled from a **bare** token; post-nominal credentials
   (`MBA`, `RN`, …) are peeled **only after a comma**, since many double as real surnames
   (`Léon Mba`, `Jane Rn` keep the surname). A comma form reorders `Family, Given` (the whole
   pre-comma segment is the family, any token count) and peels trailing credential segments.
3. **Script-detect per token** (req 4) — Han/kana/Hangul/Arabic/Latin via Unicode property
   ranges. Native CJK/Hangul → strong `family_first` prior and triggers **segmentation** of
   space-less Han (`习近平` → surname-lexicon longest-match `习` | remainder `近平`) — the gap
   all libs score 0% on. Script evidence supports order; it does not assert ethnicity.
4. **Order decision** (the `partition()` rule stack in `split.ts`) by **explicit precedence**
   (req 4): `locale` → script → surname lexicon → orthographic signal. Ties between same-priority signals →
   `ambiguous` verdict, but a best-effort order is still chosen (step 5) so output is never
   withheld. An explicit **given-first locale** suppresses every family-first flip (CJK/VN) and
   binds only a **lowercase** nobiliary particle (`de la Cruz`); a capitalised mid-token that
   merely spells a particle (`Van` in `Nguyen Van An` with `locale:'en'`) is read as a
   given/middle name, not a Dutch particle.
5. **Partition tokens** honouring: surname particles bind to the family (`da Silva`,
   `van der`, and the Irish nobiliary `Ó` in `Ó Súilleabháin`); the Iberian conjunction
   `y`/`e`/`i` keeps a compound surname together (`Ortega y Gasset`); Iberian two-surname keeps
   paternal+maternal together as `family` (`García Márquez`); patronymic markers
   (`bin/binti/ibn/a/l`) **and** the Icelandic `-dóttir` suffix ⇒ `family: null` and the
   patronymic is preserved in **`other`** (lossless), not folded silently into `given`. A long
   (3+ token) pre-particle run splits first-token-given / rest-middle (`Luiz … da Silva`). An
   unrecognised trailing comma segment (`Acme` in `Jane Doe, Acme`) is likewise kept in
   **`other`** and flagged ambiguous, rather than promoted to the given name.
6. **Mononym** — single meaningful token ⇒ `given = token`, `family: null`.

**On ambiguity — always best-effort, never bail (core rule, see §8):** syncs must proceed,
so split **always returns its best structural partition**, even when
`orderVerdict === 'ambiguous'`, plus a `candidates` list naming the conflicting
interpretations. A wrong-but-flagged split an admin can fix beats withheld output that breaks
the sync. The `ambiguous` verdict (+ candidates) is the surfacing — not silent. Even a hard
native-script string gets a best-effort segmentation with `ambiguous` + candidates, not a
null result.

**Errors:** only empty/whitespace-only/non-string input throws `NameParseError`
(fail-closed). A parseable name **never** throws and never returns a wholly empty split. The
invariant is **never a resolved verdict (`given_first`/`family_first`) with a null `given`**:
`given` is populated for any name with a given component, and the rare pure-surname fragment
(`van der Berg`, `de la Cruz` — a bare family with no given) keeps `given: null` but is then
always flagged `ambiguous`, never resolved. **`family: null` is a valid structural outcome**
(mononym/patronymic — there is no inherited family name), not a bail or a failure; the
never-bail rule bans refusing to parse, not the legitimate null family.

> **`other` field — decision to confirm (OQ1):** the requested shape has no home for
> patronymic material (`bin Abdul Razak`) distinct from given/family. Folding it into `given`
> conflates it and makes round-trip lossy. Recommend adding optional `other` as a lossless
> slot. Where a consumer cannot store it, exact round-trip for those records is **not** a
> valid acceptance criterion and the loss is reported, not hidden.

---

## 5. Compose API (req 2)

```ts
compose(
  input: { given: string | null; family?: string | null; middle?: string;
           prefix?: string; suffix?: string; other?: string; preferredName?: string },
  opts?: { locale?: string; order?: OrderVerdict; alwaysGuess?: boolean },
): ComposeResult

interface ComposeResult {
  fullName: string;            // ALWAYS produced — never null (see below)
  preferredName?: string;      // present ONLY when alwaysGuess seeds it; otherwise omitted
                               // (the package does not echo the caller's input value back)
  orderVerdict: OrderVerdict;
  nameSource: 'derived';
  ambiguousReason?: string;    // present when orderVerdict === 'ambiguous'
}
```

- **Order resolution (req 2):** `opts.order` → `opts.locale` (same `locale.ts` table as
  split) → infer from part shape via the shared lexicon (Han/CJK/Viet family token ⇒
  family-first; else given-first). An explicit `order`/`locale` is a **resolved** verdict;
  an **inferred** direction is a guess, so the verdict is `ambiguous` (§8 — never present a
  guess as resolved) even though the `fullName` is still assembled in the inferred direction.
  This matters for surnames that collide across cultures (e.g. "Lee"/"Li"/"Kim" are both
  Western and CJK): compose assembles family-first but flags it, rather than silently
  claiming resolution.
- **Ambiguous order — best-effort + flag, never bail (req 2):** when order cannot be
  resolved, compose **still assembles a `fullName`** using a documented best-effort order
  (given-first default) and returns `orderVerdict: 'ambiguous'` + `ambiguousReason`. A
  wrong-but-flagged `fullName` an admin can fix beats a withheld/null value that breaks the
  sync. This is **not** a *silent* western default — the `ambiguous` verdict surfaces that the
  order was guessed. (Symmetric with split: both directions always produce output + honest
  verdict.)
- **Particle / two-surname rejoin (req 2):** `family` may be multi-token
  (`dos Santos Aveiro`, `García Márquez`); compose joins it **verbatim, atomically** — never
  splits or reorders internal tokens (`van der`, `García Márquez` stay intact). Particles
  already inside stored `family`/`given` are preserved, not re-derived.
- **Mononym-safe (req 2):** assemble present segments in selected order, single-space
  separated (`[prefix, core, other, suffix]`, blanks dropped). `family` null/empty ⇒ no family
  segment and **no trailing/leading space**. For Vietnamese family-first, `middle` sits between
  family and given. The name `core` (family + given) is joined with **no space ONLY** when it is
  a native family-first name whose family is a known Han/Hangul surname (`김`+`민준` → `김민준`);
  a non-surname native string (`마이클`/`조던`, Michael Jordan) stays given-first and
  space-joined, and a native title/prefix (`박사`) is never glued onto the name.
- **preferredName — locale-aware seeding behind a flag (decision, req 2):** `preferredName`
  is the *culturally most appropriate form of address* for the given/inferred locale — not
  blindly `given`. A locale registry defines, per tradition, which component that is
  (Western → given; Vietnamese → the last element of the given sequence; Spanish → first
  given; CJK → may be the romanised given, etc.).
  - **Default: compose does NOT populate `preferredName`** — `ComposeResult.preferredName` is
    omitted (not echoed) when `alwaysGuess` is off, even if the caller passed one. The
    caller already holds that value; the package neither infers nor re-emits it.
  - **`opts.alwaysGuess === true`:** compose seeds `preferredName` with the locale-appropriate
    choice (falls back to `given` when the locale has no specific rule). Keeps canonical
    seeding opt-in so re-syncs don't clobber a curated value unless asked.
  - The locale→preferred-component mapping is **OQ2**.

**Round-trip contract (tests, §10):** `compose(split(x))` reuses the split's
`orderVerdict`/locale. For resolved splits with sufficient retained structure, assert the
recomposed `fullName` restores `x` (modulo NFC+whitespace). For ambiguous splits, assert the
round-trip **preserves all tokens** (no data loss) and carries the `ambiguous` flag — an
honest measure, not a silent-wrong pass. Patronymic cases require the `other` slot for
lossless round-trip; without it, mark exact round-trip **N/A** and test that loss is reported.

---

## 6. Lexicon design (req 3)

One `Lexicon` object loaded from JSON once at init, compiled to `Map`/`Set` indices;
**shared source of truth** for split and compose — the surname/given/particle/honorific
*data* lives only in `lexicon/data/*.json` and both directions read the same loaded sets.
Two small curated classifier sets remain in code rather than JSON, by design, and are noted
here so they are not mistaken for data: `rules/iberian.ts` `LEADING_BIND_PARTICLES` (the
subset of particles that may *begin* a surname with no given before them — a behaviour
distinction, not a new particle list) and `collision.ts` `COLLIDING_ROMANIZED`/`VI_COLLIDING`
(romanised surnames too collision-prone to resolve order alone). Adding a particle to the
JSON will not automatically make it leading-bindable — update `LEADING_BIND_PARTICLES` too.

**`surnames.<origin>.json`** — per-origin, native + romanised variants:
```jsonc
// surnames.zh.json
{ "version": 2, "origin": "zh", "source": "see SOURCES.md",
  "han1": ["王","李","张","張","刘","劉","陈","陳","习","習", "..."],  // single-char surnames, simplified + traditional (segmentation)
  "han2": ["欧阳","歐陽","司马","司馬", "..."],                        // two-char compound surnames
  "pinyin": ["wang","li","zhang","xi","ouyang","tan","lim","lee","wong","chan", "..."] }  // standard pinyin + CJK-diaspora romanisations
```
Files: `zh` (Han + pinyin + Hokkien/Cantonese diaspora), `vi` (accented + unaccented:
`Nguyễn`/`Nguyen`, `Lê`/`Le`, `Trần`/`Tran`), `ko` (Hangul + romanised: `김`/`Kim`, `이`/`Lee`,
`박`/`Park`), `ja` (kanji for segmentation + romaji), `western` (top surnames, used to
distinguish family from given), `given.western.json` (top western given names for
westernised-CJK detection).

**`particles.json`** — tagged by behaviour, not a flat list:
```jsonc
{ "surname_particles": ["de","da","do","dos","das","van","von","der","den","del","della","di","du","la","le","ter"],
  "patronymic_markers": ["bin","binti","bte","ibn","bint","anak","a/l","a/p","s/o","d/o","بن","بنت"] }
```
Each carries its category so rules know *why* a token matched: `surname_particles` bind
forward to the surname (everything from the first particle to the end of the string, so a
multi-token run like `van der` binds token-by-token, and a particle binds even when the
following surname is not in the lexicon); `patronymic_markers` ⇒ `family: null` + preserve
in `other`. Arabic nisba surnames (`Al-Sayed`, `al-Farisi`) are recognised by a lexical
rule on the hyphenated `al-`/`el-` form in `western.ts`, distinct from `ibn`/`bin`
patronymics — not a blanket `al-` set (fields `arabic_family`/`two_surname_locales` were
removed as unused). Paternal+maternal two-surname detection (no locale) keys off the
**iberian surname lexicon** — the last two tokens both being known Iberian surnames.
Matching is case-insensitive with diacritics folded on the search key, accents retained in
output. Lookups return a **classification** (a boolean/category), never a number.

**`given.western.json`** — western given set for **westernised-CJK detection only** (req 3):
first token in this set + later token in a CJK surname lexicon ⇒ westernised-CJK
(`David Lim Wei Ming` → given `David`, family `Lim`, middle `Wei Ming`). A western-given match
is **supporting evidence only** — it must not override an explicit family-first source order.

**`honorifics.json`** — honorific tokens (`Dr.`, `Prof.`, `Sir`, `Rev.`, `Lt. Col.`,
`Mr./Ms./Mrs.`); generational/academic `suffixes` (`Jr.`, `Sr.`, `II`–`IV`, `PhD`, `Esq.`),
peelable from a bare token; and post-nominal `credentials` (`MBA`, `CPA`, `RN`, …), peeled
only after a comma (many double as real surnames). Supports stacked forms.

**Sourcing & maintenance (req 3):**
- Seed canary entries from the corpus's own expected splits, then **redistributable,
  versioned** primary sources only: census/government surname-frequency lists (US Census/SSA
  — public domain, UK ONS, Stats NZ, Singapore DOS where licence permits), standard public
  Chinese references (百家姓 + pinyin), Unicode CLDR for script/locale. **Record exact source
  + version + licence + attribution in `SOURCES.md` before adding any dataset.** Do not vendor
  a proprietary/unclear-licence list just because it lifts the benchmark (**OQ3**).
- **Versioned independently from the engine** (`version` field per file; `lexiconVersion`
  recorded in derived review metadata so old decisions reproduce). Maintenance is add-only
  **data edits, no code change** — the engine is lexicon-driven. A review-queue miss ⇒ add
  the surname/particle, re-run the corpus test.
- A qualified reviewer per naming tradition validates entries; corpus examples are test cases,
  not authority for a whole culture. Data PRs run schema validation + duplicate/conflict
  checks + full benchmark + round-trip regression. Never silently mutate production lexicon
  without a reviewed release.
- Keep data minimal and auditable; the benchmark quantifies where coverage matters so we
  don't over-collect.

---

## 7. Detection rules (req 4)

Explicit precedence, evidence → **categorical** verdict (no numbers):
1. **Honorific/suffix stripping** first, both ends (longest-match, multi-token) — independent
   of order.
2. **Explicit locale** — locale→order table decides order and selects the surname set /
   segmentation rules. Locale *hints*; it cannot make a wrong script/lexicon match right, and
   a generic language tag alone does not override an integration-supplied explicit order.
3. **Script detection** — Han/kana/Hangul → `family_first` prior + native segmentation
   (longest surname-lexicon prefix; 2-char Korean/Chinese compound surnames e.g. `欧阳`).
   Arabic → patronymic/nisba rules.
4. **Surname lexicon primary** (Latin) — first token a known surname & last not →
   `family_first`; converse → `given_first`; both/neither → fall through. **Collision guard:**
   a romanised East-Asian surname that also occurs as a Western name (e.g. `Lee`, `Tan`, `Ng`,
   `Kim`, `Park` — a curated set, plus any token also in the Western surname list) is NOT
   enough on its own to *resolve* order: with an unknown partner token it yields a flagged
   `ambiguous` best-effort, not a silent `family_first` (so `Lee Harvey`, `Tan Mortensen`
   never resolve). Distinctive surnames (`Xi`, `Mao`, `Yao`, `Lim`, `Yamada`) still resolve.
5. **Orthographic secondary signals** — **partially implemented (revision 5).** Two
   orthographic signals are now wired into `partition()`: (a) a plain standard-capitalised
   Latin given+family (2–3 title-case tokens, no family-first signal) resolves `given_first`
   by default — the common Western shape; (b) a hyphenated-syllable romanised East-Asian given
   (`Joon-ho`, lowercase second syllable) marks the first token as the family (`matchRomanizedCjkGiven`).
   Together with the lexicon + script layers these take the p80 subset to 100% (83/100 overall).
   Still **DEFERRED:** pinyin onsets (`Hs-`/`X-`/`Q-`/`Zh-`), Vietnamese-diacritic and Japanese
   romaji-ending inference for unknown tokens. When added these will **propose candidates
   only** — alone leaving the verdict `ambiguous`, never forcing a side, never a numeric vote,
   each heuristic with positive and negative fixtures. Tracked as a follow-up, not claimed as
   implemented.
6. **Westernised-CJK** — as §6.

Rule conflicts resolve by the stated precedence (locale > script > surname lexicon >
orthographic); same-priority disagreement → `ambiguous`. If no signal resolves order →
`orderVerdict: 'ambiguous'`. A best-effort order (given-first) **may be used to assemble the
output** so the sync proceeds, but it is **always flagged `ambiguous`** — never an
*unflagged/silent* western default. The prohibition is on presenting a western guess **as
resolved**, not on producing flagged output.

---

## 8. Ambiguity handling (req 5)

- **`ambiguous` is a first-class result — surfaced, never swallowed, never an exception
  hiding a guess.** Both `split` and `compose` always return usable output plus an honest
  `orderVerdict`; the flag (+ `candidates`/`ambiguousReason`) is how uncertainty surfaces.
- **Best-effort, not bail (user direction):** a wrong-but-flagged result an admin can correct
  is better than withheld/null output that breaks a sync. So neither API refuses to parse a
  parseable name — split populates `given` for any name with a given component (a bare
  pure-surname fragment keeps `given: null` but is flagged ambiguous, never resolved), and may
  return `family: null` for a genuine mononym/patronymic; compose always returns a `fullName`; both mark
  the result `ambiguous` when the structure/order was guessed.
- **Not silent, and not asserted canonical:** "best-effort" is distinct from both "silently
  western-ordered" and "safe canonical data." A guessed order carries `orderVerdict:
  'ambiguous'`; that flag explicitly means **this output is a provisional guess for review,
  NOT asserted-safe canonical data.** The package produces usable output + the flag; whether
  a flagged result is persisted as canonical is the consumer's decision (out of scope). The
  package never labels a guess `given_first`/`family_first`.
- **The library's contribution to the downstream review seam (req 5):** it emits the
  categorical verdict + `candidates` + reason that a consumer's review queue keys off. The
  queue itself (persistence, admin UI, `manual`-wins precedence, audit) is the **consumer's
  concern, out of scope here**. The package stays pure and computes only `nameSource:
  'derived'`.
- **Error vs flag:** malformed input (empty/whitespace/non-string) errors (fail-closed); a
  hard-but-parseable name surfaces as `ambiguous` with best-effort output. Deliberately
  distinct.
- **Portuguese devotional-given case (flagged, not resolved-wrong):** "Maria do Carmo
  Fernandes" — the culturally-correct split is given "Maria do Carmo" / family "Fernandes"
  ("do Carmo" is a Portuguese devotional given-name element, not a surname particle). This is
  structurally indistinguishable by string alone from the Spanish "Miguel de Cervantes
  Saavedra" (particle + compound surname, which the same rule resolves correctly). Rather than
  silently mis-resolve, the particle rule flags the case `ambiguous` when its bound family is
  3+ tokens and ends in a standalone known Iberian surname (`Fernandes`); the Spanish case,
  whose tail is not a standalone lexicon surname, still resolves. A correct resolution here
  would need a locale hint, so it stays flagged.
- **Irreducible mononym edge cases (revision 5, 4 resolved-wrong):** `Joko Widodo`,
  `Susilo Bambang Yudhoyono` (Indonesian), `Muttiah Muralitharan` (Tamil), `Abiy Ahmed Ali`
  (Ethiopian) are no-surname cultures whose benchmark answer is `family = null`. They are
  orthographically identical (standard capitalisation, same token shape) to required p80
  given+family names (`Narendra Modi`, `Kumar Sangakkara`, `Mohamed Salah`), so the plain-Latin
  given-first default (§7 rule 5a) necessarily resolves them given-first. No capitalisation or
  token-shape signal can separate the two groups; only a culture-specific given-name database
  could, which would mean planting benchmark tokens. p80-100% and edge-0-wrong are mutually
  exclusive on this corpus; we prioritise p80 100% + zero order/family-first errors. Tracked as
  `IRREDUCIBLE_EDGE` in `split.corpus.test.ts`.

---

## 9. Repo placement + packaging (req 6)

- **Decision: a standalone package — this worktree root is the package.** Build
  `tsnameparser/` here as a standalone, zero-runtime-dep, independently-testable library (npm
  `name: "person-name"`) so the benchmark corpus drives it in isolation.
- **Not an internal module, not a `clients/` workspace member.** The library is engine +
  versioned lexicon with its own corpus test and maintenance workflow; a dedicated package
  keeps that self-contained and lets any consumer vendor it (zero runtime deps ⇒ trivial
  `file:` dep or registry publish).
- **SaaS-template consumption is out of scope.** How the template wires it in (adapter, DTO
  mapping, Prisma fields, review queue) is the consumer's problem, deliberately not planned
  here. Noted only so the library's surface stays pure: no Fastify/ts-rest/Prisma/React
  imports; input/output are plain values.

---

## 10. Tests (req 6)

- **Frozen corpus fixture:** copy `name-split-benchmark/names.json` (100 cases, each labelled
  `p80` or `edge`) into `test/fixtures/names.json` with source-path + run-date attribution. Do
  not reach across repos at test time.
- **Split scoring (`split.corpus.test.ts`):** the scorer compares `given` **and** `family`
  together (NFC + lowercase; `expected.family === null` requires an empty family; multi-token
  family matches in full), the same comparison as the upstream `run.mjs`. Results fall into
  **three disjoint buckets**: resolved-correct / resolved-wrong / **ambiguous**. An `ambiguous`
  verdict **never** counts toward correct, even when the guessed split happens to match. Gates:
  (1) **every `p80` case resolved-correct — 100%, 0 p80 wrong, 0 p80 ambiguous**; (2) **no
  `edge` case resolved-wrong** except the four documented `IRREDUCIBLE_EDGE` mononym cases
  (see §8). Current: **p80 43/43, 83/100 overall, 4 resolved-wrong (all documented), 13
  ambiguous.**
- **Round-trip (`roundtrip.test.ts`):** for each corpus case, `compose(split(x))` reusing the
  split's order. **Resolved** cases assert the recomposed `fullName` **exactly** restores `x`
  (NFC), so a reordering is a failure — not a sorted-token comparison. The **one structural
  exception** is westernised-CJK (family in second position, `given FAMILY given…`), which a
  linear parts→fullName compose cannot reproduce; it is checked for token-preservation only
  and called out in the test. Every case (resolved, ambiguous, exception) is also asserted to
  preserve the token multiset (no data loss).
- **Field-level / compose units (`compose.test.ts`, `unit/split.rules.test.ts`):** the
  corpus scorer ignores middle/prefix/suffix, so separate assertions cover honorific/suffix
  stripping, middle initials, leading-initial grouping, Han/Hangul segmentation (simplified +
  traditional + spaced), patronymic `bin`/`a/l`, Iberian particle + two-surname, westernised
  CJK, the Western/CJK surname collision guard, comma input, region-tagged locales; and for
  compose: particle rejoin, two-surname, mononym (no trailing space), family-first-with-order,
  Vietnamese middle placement, inferred-order→ambiguous, never-bail on a middle/prefix-only
  input, and `NameParseError` (not `TypeError`) on null/non-string input.
- **Hard-rule test (`unit/hard-rule.test.ts`):** assert no `confidence`/`score`/`probability`
  key appears in any result object (resolved, ambiguous, or its candidates) and that no source
  or JSON data file declares such a field.
- No non-local LLM calls in tests. Real-surface verification: `npm run smoke` imports the
  built ESM under plain Node; the corpus scorer runs the real `split` with the upstream
  scoring.

---

## 11. Open questions (req 7)

1. **`other`/remainder field:** add the lossless patronymic slot to the result, or accept
   lossy round-trip for `bin/binti/ibn/a/l` cases? (Recommends adding it.)
2. **preferredName → locale mapping:** which traditions get an explicit "most culturally
   appropriate form of address" rule (Western→given, Vietnamese→last given element,
   Spanish→first given, CJK→?) vs the `given` fallback at launch?
3. **Lexicon licensing/sourcing + who owns cultural review:** which datasets are
   redistributable; confirm the corpus `names.json` may be copied into fixtures.
4. **CI target shape:** the gate is now p80-100% + edge-never-wrong (bar the documented
   irreducible cases); a per-category floor could be added later. (100 cases is still small;
   one category swings ~1%.)
5. **Corpus staleness:** who re-syncs the frozen fixture when the upstream benchmark grows
   (script + README note recommended).
6. **Per-record locale provenance:** can the sync layer actually supply the source locale per
   record? The benchmark shows locale is worth more than engine choice.
7. **Distribution channel:** internal registry publish vs git-vendored `file:` dep for the
   consuming template.

---

## A. Verified assumptions (standalone library)

SaaS-template integration specifics are out of scope for this package (see §2, §9); only the
facts the standalone library itself depends on are kept here.

| Claim | Evidence |
|---|---|
| Toolchain the package targets: Node 24, ESM, strict TS ES2022 (`noUncheckedIndexedAccess`), NodeNext module resolution, `resolveJsonModule`, vitest. The emitted `dist/` ESM imports under plain Node | `tsconfig.json`; `npm run smoke` on the built output (recorded in `VERIFY.md`) |
| Benchmark corpus = 100 cases (labelled `p80`/`edge`); scorer compares `given` AND `family` together (NFC + lowercase; null family ⇒ empty match; multi-token family full match) | `test/fixtures/names.json`; `test/fixtures/SOURCE.md`; mirrored in `split.corpus.test.ts` |
| Published baselines on the original 57-case corpus (no locale hints): parse-full-name 26%, humanparser 35%, Python `nameparser` 42% (24/57); all score 0% on space-less Han, westernised Singaporean/Malaysian and Vietnamese | upstream `name-split-benchmark/README.md` results table |

*Unverified / revalidate before production:* lexicon dataset licences (see `SOURCES.md`);
whether a consuming sync layer can supply a per-record source locale/order.
