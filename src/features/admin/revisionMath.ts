import type { SalaryRevisionReportRow } from "./payrollViews";

/**
 * The arithmetic behind the Revisions tab's month summary: counts of first
 * salaries, raises, reductions and unchanged rows, and the net change. It
 * says "unknown" rather than printing a partial number as if it were the
 * whole.
 */

export interface MonthSummary {
  revisions: number;
  first: number;
  raises: number;
  cuts: number;
  unchanged: number;
  /** Null when no row can be compared, or when one cannot be priced: a
   *  partial total would read as the month's net change. */
  net: number | null;
}

export function summarise(rows: SalaryRevisionReportRow[]): MonthSummary {
  let first = 0;
  let raises = 0;
  let cuts = 0;
  let unchanged = 0;
  // Paise, not rupees: three deltas that cancel must land on exactly zero,
  // not on 1e-13 rupees printed as "+₹0.00".
  let netPaise = 0;
  let comparable = 0;
  let unknown = false;
  for (const row of rows) {
    if (row.previousFrom === null) {
      first += 1;
      continue;
    }
    if (!isPriced(row.monthlyGross) || !isPriced(row.previousGross)) {
      unknown = true;
      continue;
    }
    const change = paise(row.monthlyGross) - paise(row.previousGross);
    comparable += 1;
    netPaise += change;
    if (change > 0) raises += 1;
    else if (change < 0) cuts += 1;
    else unchanged += 1;
  }
  return {
    revisions: rows.length,
    first,
    raises,
    cuts,
    unchanged,
    net: comparable > 0 && !unknown ? netPaise / 100 : null,
  };
}

/** Money as whole paise, so 2dp text never leaves a float residue. */
function paise(value: string): number {
  return Math.round(Number(value) * 100);
}

/** A 2dp money string the BE actually priced. A blank string is absent, not
 *  zero: `Number("")` is 0. */
function isPriced(value: string | null): value is string {
  return value !== null && value.trim() !== "" && Number.isFinite(Number(value));
}
