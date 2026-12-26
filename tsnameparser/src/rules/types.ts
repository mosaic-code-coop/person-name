import type { OrderVerdict } from '../enums.js';

/** A structural partition proposed by a rule. */
export interface Partition {
  given: string | null;
  family: string | null;
  middle?: string;
  other?: string;
  orderVerdict: OrderVerdict;
  /** Short human reason, surfaced in candidates for ambiguous results. */
  reason: string;
}
