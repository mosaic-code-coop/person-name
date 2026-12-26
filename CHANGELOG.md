# Changelog

## 0.1.0

### Features

* initial release: `split(fullName)` and `compose(parts)` with a culture-aware
  surname/particle/honorific lexicon, categorical `orderVerdict`
  (`given_first` | `family_first` | `ambiguous`) and never a numeric confidence score.
* never-bail: both directions always return a best-effort result; `given` is populated for
  any parseable name, `family: null` is a valid mononym/patronymic outcome, and a resolved
  verdict never carries a null `given`.
* 100-case p80/edge benchmark with a p80 coverage gate (100% resolved-correct on the
  common-name set).
