/**
 * Money and month helpers for the payroll config surfaces. The BE carries
 * money as exact 2dp text ("20000.00"); the console shows rupees and sends
 * the text back normalized, so a display re-format never touches a stored
 * figure.
 */

import type { DivisorConvention } from "./payrollViews";
import type { RunSummary } from "./payrollRunApi";

const RUPEES = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** "20000.00" → "₹20,000.00". Unparseable text renders as given — the BE's
 *  money text is trusted at the boundary and never silently rewritten. */
export function fmtMoney(text: string): string {
  const value = Number(text);
  if (!Number.isFinite(value)) return text;
  return RUPEES.format(value);
}

/** "1 component" / "3 components" — a count reads as a sentence, not a
 *  number glued to a label. Used by the setup tabs' summary lines. */
export function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

/** The one sentence the approve and lock dialogs show the owner before the
 *  irreversible click: the month's net pay. Null when the run carries no
 *  totals (an older run, or one still running) — the dialogs then say
 *  nothing rather than print ₹0.00 for an amount nobody knows. An
 *  all-skipped run has real "0.00" totals and reads as ₹0.00. */
export function fmtNetPayLine(
  month: string,
  summary: RunSummary | null | undefined,
): string | null {
  const netPay = summary?.totals?.netPay;
  // The type says 2dp text; an older BE can still answer null for a total it
  // never recorded, and `.trim()` on that would blank the whole card. An
  // unknown amount says nothing, exactly like a missing one.
  if (typeof netPay !== "string" || netPay.trim() === "") return null;
  return `Net pay for ${fmtMonthHead(month)} is ${fmtMoney(netPay)}.`;
}

/** "20000" / "20,000" / "20000.5" → "20000.00", or null when the field does
 *  not carry a usable non-negative amount. The dialogs call this right
 *  before send; the wire never sees a display string. */
export function normalizeMoney(raw: string): string | null {
  const cleaned = raw.replace(/[,\s₹]/g, "");
  if (!/^\d{1,12}(\.\d{1,2})?$/.test(cleaned)) return null;
  return Number(cleaned).toFixed(2);
}

/** A formula line's percent, clamped to the builder's UI bound (0 < p ≤ 100)
 *  with two decimals — a UI rule; the BE validates the wider AST shape. The
 *  bound is re-checked AFTER rounding: "0.001" rounds to 0, and a zeroed
 *  percent must not ride the wire looking valid. */
export function normalizePercent(raw: string): number | null {
  const value = Number(raw);
  if (!Number.isFinite(value) || value <= 0 || value > 100) return null;
  const rounded = Number(value.toFixed(2));
  return rounded <= 0 ? null : rounded;
}

/** "2026-11" → [2026, 11]; null for anything that is not a real month. The
 *  wire carries YYYY-MM, so a malformed value must pass through, never be
 *  rolled into a distant date by the Date constructor. */
function parseMonth(month: string): [number, number] | null {
  const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(month);
  return match === null ? null : [Number(match[1]), Number(match[2])];
}

/** A YYYY-MM month as the owner reads it — "October 2026". Shared by the
 *  Runs panel and the run watcher's toasts, so a month never reads two ways. */
export function fmtMonthHead(month: string): string {
  const parsed = parseMonth(month);
  if (parsed === null) return month;
  const [year, mon] = parsed;
  return new Date(year, mon - 1, 1).toLocaleDateString("en-IN", {
    month: "long",
    year: "numeric",
  });
}

/** The month after a YYYY-MM one — "December 2026" for "2026-11", used by the
 *  reminder's pay-by line. A malformed month passes through. */
export function fmtNextMonth(month: string): string {
  const parsed = parseMonth(month);
  if (parsed === null) return month;
  const [year, mon] = parsed;
  return fmtMonthHead(
    mon === 12 ? `${year + 1}-01` : `${year}-${String(mon + 1).padStart(2, "0")}`,
  );
}

/** How a day's pay is worked out, in the words the console shows. One map:
 *  `short` is the fact value, `radio` is the divisor card's option label. */
export const DIVISOR_WORDS: Record<DivisorConvention, { short: string; radio: string }> = {
  "fixed-26": { short: "26 days", radio: "26 days (default)" },
  "fixed-30": { short: "30 days", radio: "30 days" },
  calendar: { short: "Actual days in the month", radio: "Actual days in the month" },
};
