# person-name

Zero-runtime-dependency TypeScript library that **splits** a canonical `fullName` into
structured parts and **composes** a `fullName` back from parts, for bidirectional CRM sync.
Accuracy comes from a culture-aware surname/particle/given lexicon (JSON data), not a clever
engine.

- Categorical order verdict only: `given_first | family_first | ambiguous`. **Never a numeric
  confidence score.**
- Best-effort, never bail: a parseable name always returns a usable result; uncertainty is
  surfaced as `orderVerdict: 'ambiguous'` (+ `candidates`), never withheld. Resolved verdicts
  are high-precision but not infallible; genuinely undecidable splits are flagged `ambiguous`
  rather than guessed as resolved (see [`DESIGN.md`](DESIGN.md) §7–§8).
- Fail-closed on genuinely empty/invalid input (throws `NameParseError`).

Design rationale, lexicon sourcing, detection precedence and open questions: [`DESIGN.md`](DESIGN.md).

## Install & build

```sh
npm install        # installs the dev toolchain (typescript + vitest)
npm run build      # tsc -> dist/ (runnable ESM + .d.ts, JSON data copied alongside)
npm run smoke      # build, then import the built ESM under plain Node to prove it loads
```

`package.json` `exports`/`main`/`types` resolve to the built `dist/`. A consumer vendoring
this package via a `file:`/git dependency triggers the `prepare` script, which builds
`dist/` on install, so no manual build or `node_modules` symlink is needed on their side.

> No `package-lock.json` is committed: this development sandbox blocks the npm registry, so
> a clean, reproducible lockfile cannot be generated here (a lockfile built against the
> offline cache pulls in unrelated sibling-project entries). Generate one with a normal
> `npm install` in an environment with registry access before publishing.

## Usage

```ts
import { split, compose, OrderVerdict } from 'person-name';

split('Xi Jinping');
// { given: 'Jinping', family: 'Xi', orderVerdict: 'family_first', nameSource: 'derived' }

split('Najib bin Abdul Razak');
// { given: 'Najib', family: null, other: 'bin Abdul Razak',
//   orderVerdict: 'given_first', nameSource: 'derived' }

split('Zorbi Qlunk'); // unknown → best-effort + flagged
// { given: 'Zorbi', family: 'Qlunk', orderVerdict: 'ambiguous',
//   candidates: [...], nameSource: 'derived' }

compose({ given: 'Guan Eng', family: 'Lim' }, { order: OrderVerdict.FamilyFirst });
// { fullName: 'Lim Guan Eng', orderVerdict: 'family_first', nameSource: 'derived' }

compose({ given: 'Prince', family: null });
// { fullName: 'Prince', ... }   // mononym-safe: no trailing space
```

`split(fullName, { locale? })` and `compose(parts, { locale?, order?, alwaysGuess? })`.
Locale is an optional hint that is applied when supplied; there is no locale auto-detection.

## Test

```sh
npm test           # vitest (unit + corpus + round-trip)
npm run bench      # corpus score only
npm run typecheck  # tsc --noEmit (type check incl. tests)
```

## Benchmark result

Scored against the frozen 57-case multicultural corpus (`test/fixtures/names.json`), no
locale hints, comparing `given` AND `family` (NFC + lowercase) with the same scorer as the
upstream benchmark. Results are reported in three disjoint buckets:

- **44/57 resolved-correct (77%)** — above the best unaided baseline (Python `nameparser`,
  24/57 = 42%).
- **0 resolved-wrong** — no name is silently mis-split as a resolved answer.
- **13 flagged ambiguous** — surfaced for review, never counted as correct. These are cases
  that need cultural knowledge no space-separated string carries (e.g. Javanese no-surname
  `Joko Widodo`, South-Indian initials `A. R. Rahman`, the Portuguese composite given
  `Maria do Carmo Fernandes`, a surname that doubles as a Western name with an unknown
  partner token).
