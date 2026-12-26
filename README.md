# person-name

In-process TypeScript name split/compose for CRM people-records sync.

- **`split(fullName, { locale? })`** — best-effort split of a canonical `fullName` into
  `{ given, family, middle?, prefix?, suffix? }` + a categorical order verdict (outbound).
- **`compose(parts, { locale? })`** — compose a canonical `fullName` from parts (inbound).

Accuracy comes from a portable surname/particle/western-given **lexicon** (JSON), not the
engine. Categorical order verdict only (`given_first | family_first | ambiguous`) — never a
numeric confidence score.

## Status

Implemented. The package lives in [`tsnameparser/`](tsnameparser/) (npm name `person-name`):
zero-runtime-dep engine + lexicon JSON + vitest suite. On the 100-case multicultural corpus
(no locale hints) it resolves **100% of the p80 subset (43/43)** correctly and **83/100
overall** (best unaided baseline is 42%). See
[`tsnameparser/README.md`](tsnameparser/README.md) for usage and
[`tsnameparser/DESIGN.md`](tsnameparser/DESIGN.md) for the design of record.
