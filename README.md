# person-name

In-process TypeScript name split/compose for CRM people-records sync.

- **`split(fullName, { locale? })`** — best-effort split of a canonical `fullName` into
  `{ given, family, middle?, prefix?, suffix? }` + a categorical order verdict (outbound).
- **`compose(parts, { locale? })`** — compose a canonical `fullName` from parts (inbound).

Accuracy comes from a portable surname/particle/western-given **lexicon** (JSON), not the
engine. Categorical order verdict only (`given_first | family_first | ambiguous`) — never a
numeric confidence score.

## Status

Design/implementation plan only — no engine code yet. See
[`tsnameparser/DESIGN.md`](tsnameparser/DESIGN.md) for the full design: APIs, lexicon,
detection rules, ambiguity handling, tests, and open questions.
