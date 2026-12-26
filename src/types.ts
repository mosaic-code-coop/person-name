import type { OrderVerdict } from './enums.js';

/** Thrown for input that is not a parseable name (empty / whitespace-only / non-string). */
export class NameParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'NameParseError';
  }
}

export interface SplitOptions {
  /**
   * BCP-47-ish language/region hint (e.g. 'zh', 'zh-SG', 'vi', 'es'). Optional. No locale
   * detection is performed; when absent, order is inferred from the lexicon/script alone.
   */
  locale?: string;
}

export interface SplitResult {
  /** Given name(s). null only for a pure-surname fragment; otherwise populated. */
  given: string | null;
  /** Family name. null = no inherited family name (mononym / patronymic culture). */
  family: string | null;
  middle?: string;
  /** Honorific(s): "Dr.", "Prof. Sir". */
  prefix?: string;
  /** Generational / post-nominal suffix: "Jr.", "III". */
  suffix?: string;
  /**
   * Lossless remainder material: a patronymic ("bin Abdul Razak", "a/l Vellu"), or an
   * unrecognised trailing comma segment ("Acme" in "Jane Doe, Acme") that is not a plausible
   * given — kept here instead of being promoted to `given`, with the verdict flagged ambiguous.
   */
  other?: string;
  orderVerdict: OrderVerdict;
  nameSource: 'derived';
  /** Conflicting interpretations when orderVerdict === 'ambiguous'. */
  candidates?: ReadonlyArray<{ given: string | null; family: string | null; reason: string }>;
  /** The locale hint supplied by the caller and applied, for provenance. Not auto-detected. */
  localeUsed?: string;
}

export interface ComposeInput {
  given: string | null;
  family?: string | null;
  middle?: string;
  prefix?: string;
  suffix?: string;
  other?: string;
  /**
   * Accepted for the canonical record shape, but deliberately INERT: compose never reads it
   * and never echoes it back (the caller already holds the value). `preferredName` is only
   * ever *produced*, by `alwaysGuess` seeding — see `ComposeResult.preferredName`.
   */
  preferredName?: string;
}

export interface ComposeOptions {
  locale?: string;
  order?: OrderVerdict;
  /** When true, seed a locale-appropriate preferredName. Default false (no inference). */
  alwaysGuess?: boolean;
}

export interface ComposeResult {
  fullName: string;
  /** Present ONLY when alwaysGuess seeded it; otherwise omitted (caller's value is not echoed). */
  preferredName?: string;
  orderVerdict: OrderVerdict;
  nameSource: 'derived';
  /** Present when orderVerdict === 'ambiguous'. */
  ambiguousReason?: string;
}
