/**
 * Categorical enums for the name engine.
 *
 * HARD RULE (see CLAUDE.md): a verdict is ALWAYS one of a small set of written-down
 * categories. There is NEVER a numeric confidence / score / probability field — a
 * self-reported model/heuristic number is uncalibrated and invites false precision.
 *
 * Not a TS `enum` (not Node-runnable without a flag, poor JS interop): a `const`
 * object + a derived union type instead.
 */

export const OrderVerdict = {
  /**
   * given_first — given name(s) precede the family name
   * (Western / Indonesian / South-Asian-Latin order, e.g. "John Smith").
   * Compose renders given … family.
   */
  GivenFirst: 'given_first',
  /**
   * family_first — the family name precedes the given name(s)
   * (Chinese / Japanese / Korean native or known family-first locale, Vietnamese,
   * Hungarian, e.g. "習近平", "Lim Guan Eng").
   */
  FamilyFirst: 'family_first',
  /**
   * ambiguous — the available evidence does not justify exactly one ordering. The
   * output is a FLAGGED best-effort guess for review, never presented as resolved.
   */
  Ambiguous: 'ambiguous',
} as const;
export type OrderVerdict = (typeof OrderVerdict)[keyof typeof OrderVerdict];

export const NameSource = {
  /** source — upstream verbatim, no local transform. */
  Source: 'source',
  /** manual — admin-edited; wins over derived; never auto-overwritten. */
  Manual: 'manual',
  /** derived — produced by this package (split or compose). */
  Derived: 'derived',
} as const;
export type NameSource = (typeof NameSource)[keyof typeof NameSource];
