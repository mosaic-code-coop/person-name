# person-name

Zero-runtime-dependency TypeScript library that **splits** a canonical `fullName` into
structured parts and **composes** a `fullName` back from parts, for bidirectional CRM sync.
Accuracy comes from a culture-aware surname/particle/given lexicon (JSON data), not a clever
engine.

- Categorical order verdict only: `given_first | family_first | ambiguous`. **Never a numeric
  confidence score.**
- Best-effort, never bail: a parseable name always returns a usable result; uncertainty is
  surfaced as `orderVerdict: 'ambiguous'` (+ `candidates`), never a silent wrong guess.
- Fail-closed on genuinely empty/invalid input (throws `NameParseError`).

Design rationale, lexicon sourcing, detection precedence and open questions: [`DESIGN.md`](DESIGN.md).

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
Locale is optional and detected when absent.

## Develop

```sh
npm install        # or symlink node_modules to a checkout that has vitest + typescript
npm test           # vitest (unit + corpus + round-trip)
npm run bench      # corpus score only
npm run typecheck  # tsc --noEmit
```

## Benchmark result

Scored against the frozen 57-case multicultural corpus (`test/fixtures/names.json`) with the
same scorer as the upstream benchmark (given AND family, NFC + lowercase): **51/57 (89%)**
with no locale hints — above the best unaided baseline (Python `nameparser`, 42%). Remaining
misses are cases needing cultural knowledge no space-separated string carries (e.g. Javanese
no-surname `Joko Widodo`, South-Indian initials `A. R. Rahman`); they surface, they are not
silently mis-split.
