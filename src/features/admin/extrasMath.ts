import type { OffCycleLineView } from "./extrasApi";
import type { SalaryStructureLineView, SalaryStructureView } from "./payrollViews";
import { fmtMoney, fmtMonthHead } from "./payrollFormat";

/**
 * Pure helpers for extra payments: parsing the signed amount the admin types,
 * the totals (integer paise, so ₹0.10 + ₹0.20 is exactly ₹0.30), the
 * recovered/carried note, the row's actions, the repeat preview and the
 * monthly salary the over-salary warning compares with.
 */

/** "5000", "-500", "−500" (U+2212), "1,000.50" → a non-zero number with at
 *  most two decimals; null for anything else. iOS's decimal keypad has no
 *  minus key, so the field is plain text and this is its only parser. */
export function parseSignedMoney(raw: string): number | null {
  const spaced = raw.replace(/[\s₹]/g, "").replace(/^−/, "-");
  // Commas must sit where a grouping would ("1,000", "1,00,000"): "5,0" is
  // a typo to refuse, not 50 rupees to save.
  if (spaced.includes(",") && !/^-?\d{1,3}(,\d{2,3})+(\.\d+)?$/.test(spaced)) return null;
  const cleaned = spaced.replace(/,/g, "");
  if (!/^-?\d{1,10}(\.\d{1,2})?$/.test(cleaned)) return null;
  const value = Number(cleaned);
  if (!Number.isFinite(value) || value === 0) return null;
  return value;
}

export const toPaise = (rupees: number): number => Math.round(rupees * 100);
const fromPaise = (paise: number): string => (paise / 100).toFixed(2);

/** Signed money: "₹5,000.00" / "−₹500.00". */
export function fmtSigned(amount: number): string {
  return amount < 0 ? `−${fmtMoney(fromPaise(-toPaise(amount)))}` : fmtMoney(amount.toFixed(2));
}

/** The part of an Applied recovery that carries to the next salary, in
 *  paise; null when it is not an Applied recovery with a known deduction. */
function carriedPaise(line: OffCycleLineView): number | null {
  if (line.status !== "applied" || line.amount >= 0 || line.recoveredAmount === null) return null;
  const owed = -toPaise(line.amount);
  return Math.max(0, owed - toPaise(line.recoveredAmount));
}

/** What an Applied recovery's payslip did (O2): `recoveredAmount` is a
 *  positive total, the line's amount is negative. */
export function recoveryNote(line: OffCycleLineView): string | null {
  const carried = carriedPaise(line);
  if (carried === null || line.recoveredAmount === null) return null;
  if (carried === 0) return "Recovered in full.";
  const later = fmtMoney(fromPaise(carried));
  if (toPaise(line.recoveredAmount) === 0) {
    return `Nothing recovered this month. ${later} will be recovered from the next salary.`;
  }
  return `${fmtMoney(fromPaise(toPaise(line.recoveredAmount)))} recovered. ${later} will be recovered from the next salary.`;
}

export interface ExtrasTotals {
  earnings: number;
  /** Positive: the size of the recoveries. */
  recoveries: number;
  net: number;
  carried: number;
}

export function extrasTotals(lines: OffCycleLineView[]): ExtrasTotals {
  let earnings = 0;
  let recoveries = 0;
  let carried = 0;
  for (const line of lines) {
    const paise = toPaise(line.amount);
    if (paise > 0) earnings += paise;
    else recoveries -= paise;
    carried += carriedPaise(line) ?? 0;
  }
  return {
    earnings: earnings / 100,
    recoveries: recoveries / 100,
    net: (earnings - recoveries) / 100,
    carried: carried / 100,
  };
}

export interface RowState {
  canEdit: boolean;
  canCancel: boolean;
  canCancelGroup: boolean;
  /** Applied lines are fixed with a new line in the salary month. */
  isApplied: boolean;
}

/** A Staged line in an unlocked month can be edited and cancelled (a locked
 *  month never holds a Staged line, S4); a repeat with Staged lines left
 *  can be cancelled as a group. */
export function rowState(line: OffCycleLineView, monthLocked: boolean): RowState {
  const staged = line.status === "staged" && !monthLocked;
  return {
    canEdit: staged,
    canCancel: staged,
    canCancelGroup:
      line.repeatGroupId !== null && (line.repeatSummary?.stagedLeft ?? 0) > 0 && !monthLocked,
    isApplied: line.status === "applied",
  };
}

/** The month `by` months away from `month` (YYYY-MM). */
export function shiftMonth(month: string, by: number): string {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + by, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** `count` consecutive months from `first` (YYYY-MM). */
export function monthsFrom(first: string, count: number): string[] {
  return Array.from({ length: count }, (_, i) => shiftMonth(first, i));
}

/** "6 lines: November 2026 to April 2027, ₹12,000.00 in total." */
export function repeatPreview(first: string, count: number, amount: number): string {
  const months = monthsFrom(first, count);
  const total = (toPaise(amount) * count) / 100;
  return `${count} lines: ${fmtMonthHead(months[0])} to ${fmtMonthHead(months[months.length - 1])}, ${fmtSigned(total)} in total.`;
}

/** The structure's monthly gross, but only when every line has a usable
 *  amount — a partial sum would be a number the record never claimed. */
export function totalMonthly(lines: SalaryStructureLineView[]): number | null {
  let total = 0;
  for (const line of lines) {
    const text = line.amount ?? line.computedAmount;
    // A blank string is absent, not ₹0.00: `Number("")` is 0.
    if (text === null || text === undefined || text.trim() === "") return null;
    const value = Number(text);
    if (!Number.isFinite(value)) return null;
    total += toPaise(value);
  }
  return total / 100;
}

/** The revision in force from a date (the run uses the month's first day):
 *  the newest one starting on or before it. Ties break to the later date,
 *  so unordered input still answers the same revision. */
export function structureInForce(
  structures: SalaryStructureView[],
  firstDay: string,
): SalaryStructureView | null {
  let best: SalaryStructureView | null = null;
  for (const revision of structures) {
    if (revision.effectiveFrom.slice(0, 10) > firstDay) continue;
    if (best === null || revision.effectiveFrom >= best.effectiveFrom) best = revision;
  }
  return best;
}

/** The monthly gross of the revision in effect for `month` (the newest one
 *  starting on or before its 1st); null when none is. */
export function structureMonthlyTotal(
  structures: SalaryStructureView[],
  month: string,
): number | null {
  const effective = structureInForce(structures, `${month}-01`);
  return effective === null ? null : totalMonthly(effective.lines);
}

/** The change between two monthly grosses: the signed amount and the whole
 *  percentage of the earlier one (null when that is zero — a percentage of
 *  nothing is not a fact). Null when either gross is unreadable. */
export interface SalaryChange {
  amount: number;
  percent: number | null;
}

export function salaryChange(next: number | null, before: number | null): SalaryChange | null {
  if (next === null || before === null) return null;
  const delta = next - before;
  return {
    amount: toPaise(delta) / 100,
    percent: before > 0 ? Math.round((delta / before) * 100) : null,
  };
}

/** "Unknown employee" stands in for a name the BE could not read. */
export const nameOf = (line: Pick<OffCycleLineView, "employeeName">): string =>
  line.employeeName ?? "Unknown employee";
