import { normalizeMoney } from "./payrollFormat";
import type {
  EsiRounding,
  EsiWageBase,
  PayrollEsiConfigInput,
  PayrollEsiConfigView,
  PayrollEsiDefaultsView,
} from "./payrollViews";

/**
 * The ESI rules dialog's shape and its one set of checks. The dialog shows
 * these messages; the route action runs the same checks again, because a
 * browser is never the security boundary (the BE validates a third time).
 * Money is only ever the normalised 2dp text the wire expects.
 */

/** The BE's rate shape: 0 to 100, up to four decimals. */
export const ESI_RATE_SHAPE = /^(100(\.0{1,4})?|\d{1,2}(\.\d{1,4})?)$/;

/** ₹1 crore — the BE's own ceiling/exemption bound. */
export const ESI_MAX_AMOUNT = "10000000.00";

const DATE_SHAPE = /^\d{4}-\d{2}-\d{2}$/;

/** A real YYYY-MM-DD day, not just the shape — 2026-02-31 is not a date. */
export function isRealDay(value: string): boolean {
  if (!DATE_SHAPE.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const at = new Date(Date.UTC(year, month - 1, day));
  return at.getUTCFullYear() === year && at.getUTCMonth() === month - 1 && at.getUTCDate() === day;
}

export interface EsiDraft {
  effectiveFrom: string;
  employeeRate: string;
  employerRate: string;
  wageCeiling: string;
  dailyWageExemption: string;
  wageBase: EsiWageBase;
  rounding: EsiRounding;
}

export type EsiDraftErrors = Partial<Record<keyof EsiDraft, string>>;

const rateError = (raw: string): string | null =>
  ESI_RATE_SHAPE.test(raw.trim()) ? null : "Enter a percentage from 0 to 100, like 0.75.";

function amountError(raw: string, label: string, mustBePositive: boolean): string | null {
  const money = normalizeMoney(raw);
  if (money === null) return `Enter a valid ${label}.`;
  const value = Number(money);
  if (mustBePositive && value <= 0) return "The wage ceiling must be more than zero.";
  if (value > Number(ESI_MAX_AMOUNT)) return "Enter ₹1,00,00,000 or less.";
  return null;
}

export function esiDraftErrors(draft: EsiDraft): EsiDraftErrors {
  const errors: EsiDraftErrors = {};
  if (!isRealDay(draft.effectiveFrom.trim())) {
    errors.effectiveFrom = "Pick the date the new rules start from.";
  }
  const employee = rateError(draft.employeeRate);
  if (employee !== null) errors.employeeRate = employee;
  const employer = rateError(draft.employerRate);
  if (employer !== null) errors.employerRate = employer;
  const ceiling = amountError(draft.wageCeiling, "wage ceiling", true);
  if (ceiling !== null) errors.wageCeiling = ceiling;
  const exemption = amountError(draft.dailyWageExemption, "daily-wage exemption", false);
  if (exemption !== null) errors.dailyWageExemption = exemption;
  return errors;
}

/** The wire body, or null while a field is still invalid. */
export function esiDraftToBody(draft: EsiDraft, covered: boolean): PayrollEsiConfigInput | null {
  if (Object.keys(esiDraftErrors(draft)).length > 0) return null;
  const wageCeiling = normalizeMoney(draft.wageCeiling);
  const dailyWageExemption = normalizeMoney(draft.dailyWageExemption);
  if (wageCeiling === null || dailyWageExemption === null) return null;
  // The engine compares the date against a salary month's first day, so the
  // stored date is that resolved start — a 19 Dec pick is saved as 1 Jan.
  const effectiveFrom = esiEffectiveStart(draft.effectiveFrom.trim());
  if (effectiveFrom === null) return null;
  return {
    effectiveFrom,
    covered,
    employeeRate: draft.employeeRate.trim(),
    employerRate: draft.employerRate.trim(),
    wageCeiling,
    dailyWageExemption,
    wageBase: draft.wageBase,
    rounding: draft.rounding,
  };
}

/** The whole dated row the card's switch writes: today's policy (or the
 *  government defaults before the first save) with the switch flipped. */
export function esiBodyFromValues(
  values: PayrollEsiDefaultsView | PayrollEsiConfigView,
  covered: boolean,
  effectiveFrom: string,
): PayrollEsiConfigInput {
  return {
    effectiveFrom,
    covered,
    employeeRate: values.employeeRate,
    employerRate: values.employerRate,
    wageCeiling: values.wageCeiling,
    dailyWageExemption: values.dailyWageExemption,
    wageBase: values.wageBase,
    rounding: values.rounding,
  };
}

/** The revision in force for a salary month, given that month's first day.
 *  The engine compares against the month's first day, so a mid-month-dated
 *  row is not in force until the next month — match that, not the raw date. */
export function esiPolicyForMonth(
  rows: PayrollEsiConfigView[],
  monthStart: string,
): PayrollEsiConfigView | null {
  return (
    rows
      .filter((row) => row.effectiveFrom <= monthStart)
      .sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom))
      .at(-1) ?? null
  );
}

/** The month-start day a chosen date resolves to: a date on the 1st stays,
 *  any later day starts the following month (the BE's whole-month rule). */
export function esiEffectiveStart(day: string): string | null {
  if (!isRealDay(day)) return null;
  const [year, month] = day.split("-").map(Number);
  if (day.endsWith("-01")) return day;
  return month === 12 ? `${year + 1}-01-01` : `${year}-${String(month + 1).padStart(2, "0")}-01`;
}

/** "0.7500" → "0.75%" (trailing zeros never reach the screen). */
export function fmtRate(text: string): string {
  const value = Number(text);
  if (!Number.isFinite(value)) return text;
  return `${Number(value.toFixed(4))}%`;
}

export const ESI_ROUNDING_WORDS: Record<EsiRounding, string> = {
  up: "Round up to the next rupee",
  nearest: "Round to the nearest rupee",
  none: "No rounding",
};

export const ESI_WAGE_BASE_WORDS: Record<EsiWageBase, string> = {
  gross: "Gross",
  basic: "Basic",
};
