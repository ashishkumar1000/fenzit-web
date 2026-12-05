import { ApiError } from "../../services/api";
import {
  fetchDayStatuses,
  fetchPayslips,
  type EmployeeProfile,
  type PayslipRow,
} from "./employeeProfileApi";
import { buildBreakup, type PayslipBreakup } from "./payslipBreakup";
import { fetchExtras, type OffCycleLineView } from "./extrasApi";
import { fetchCurrentMonthStatus, fetchMonthStatus, fetchStructures } from "./payrollApi";
import type { SalaryStructureView } from "./payrollViews";
import { istToday } from "./format";
import { settle, type Slice } from "./slice";

/**
 * The profile's Payroll tab data, moved out of employeeProfileLoaders.ts
 * (it was past ~300 lines): the salary structure, the recent payslips and,
 * since 28-16, the Extras card — one month of this employee's extra
 * payments. Each slice settles on its own, so a failed read blanks one card.
 */

export interface ProfileExtras {
  /** The month shown: `?month=` when valid, else the BE's salary month. */
  month: string;
  salaryMonth: string;
  monthLocked: boolean;
  lines: OffCycleLineView[];
}

export interface ProfilePayrollData {
  structures: Slice<SalaryStructureView[]>;
  payslips: Slice<PayslipRow[]>;
  extras: Slice<ProfileExtras>;
  /** The latest payslip's day-by-day table; null while there is no payslip. */
  breakup: Slice<PayslipBreakup | null>;
}

const MONTH_SHAPE = /^\d{4}-(?:0[1-9]|1[0-2])$/;

/** The `count` month names ending with the current one (newest first). */
function recentMonths(count: number): string[] {
  const [y, m] = istToday().split("-").map(Number);
  const months: string[] = [];
  for (let i = 0; i < count; i++) {
    const d = new Date(Date.UTC(y, m - 1 - i, 1));
    months.push(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`);
  }
  return months;
}

export async function loadProfilePayroll(
  request: Request,
  token: string,
  member: EmployeeProfile,
): Promise<ProfilePayrollData> {
  // The owner is not on payroll: no reads (the page says so instead).
  if (member.isOwner === true) {
    return {
      structures: { ok: true, data: [] },
      payslips: { ok: true, data: [] },
      extras: { ok: false },
      breakup: { ok: true, data: null },
    };
  }
  const signal = request.signal;
  const userId = member.userId;
  const requested = new URL(request.url).searchParams.get("month") ?? "";
  const picked = MONTH_SHAPE.test(requested) ? requested : null;
  const fetchMonths = [...new Set([...recentMonths(3), ...(picked ? [picked] : [])])];
  // The payslips endpoint answers a whole month at once; the profile reads
  // the recent months in parallel and keeps this employee's rows.
  const [perMonth, structures, extras] = await Promise.all([
    Promise.all(fetchMonths.map((month) => settle(() => fetchPayslips(token, month, signal)))),
    settleStructures(token, userId, signal),
    settle(() => loadExtras(request, token, member.membershipId)),
  ]);
  const payslips: Slice<PayslipRow[]> = perMonth.every((slice) => slice.ok)
    ? {
        ok: true,
        data: perMonth
          .flatMap((slice) => (slice as { ok: true; data: PayslipRow[] }).data)
          .filter((row) => row.membershipId === member.membershipId)
          .sort((a, b) => b.month.localeCompare(a.month)),
      }
    : { ok: false };
  // The breakup follows the month the page shows: the picker's month, else
  // the salary month. No payslip for it means no card.
  const shown = picked ?? (extras.ok ? extras.data.month : null);
  const slip =
    payslips.ok && shown !== null
      ? (payslips.data.find((row) => row.month === shown) ?? null)
      : null;
  const breakup: Slice<PayslipBreakup | null> =
    slip === null
      ? { ok: true, data: null }
      : await settle(() => loadBreakup(token, userId, slip, signal));
  return { structures, payslips, extras, breakup };
}

/** The day-by-day table of one payslip: live attendance over its wage period. */
async function loadBreakup(
  token: string,
  userId: string,
  slip: PayslipRow,
  signal: AbortSignal,
): Promise<PayslipBreakup> {
  const [y, m] = slip.month.split("-").map(Number);
  const first = slip.wagePeriodStart ?? `${slip.month}-01`;
  const last =
    slip.wagePeriodEnd ??
    `${slip.month}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, "0")}`;
  const { days } = await fetchDayStatuses(token, userId, first, last, signal);
  return buildBreakup(slip.month, slip.lopDays, days, slip.dateOfJoining);
}

/** XP-7: the same month rule as the Extra Payments tab — the BE's salary
 *  month unless the address names a valid one. */
async function loadExtras(
  request: Request,
  token: string,
  membershipId: string,
): Promise<ProfileExtras> {
  const signal = request.signal;
  const current = await fetchCurrentMonthStatus(token, signal);
  const salaryMonth = current.runnableMonth;
  if (!MONTH_SHAPE.test(salaryMonth)) throw new Error("Malformed salary month");
  const requested = new URL(request.url).searchParams.get("month") ?? "";
  const month = MONTH_SHAPE.test(requested) ? requested : salaryMonth;
  // Never read without the filter: a missing id would list every employee's
  // lines (with cancel buttons) on this one profile.
  if (!membershipId) throw new Error("Missing membershipId");
  const [lines, status] = await Promise.all([
    fetchExtras(token, month, membershipId, signal),
    month === salaryMonth ? Promise.resolve(current) : fetchMonthStatus(token, month, signal),
  ]);
  return {
    month,
    salaryMonth,
    monthLocked: status.locked,
    lines: lines.filter((line) => line.membershipId === membershipId),
  };
}

/** The structures read: a 404 (no structure yet) reads as an honest empty,
 *  the same rule the payroll page's structures tab uses. */
async function settleStructures(
  token: string,
  userId: string,
  signal: AbortSignal,
): Promise<Slice<SalaryStructureView[]>> {
  try {
    return { ok: true, data: await fetchStructures(token, userId, signal) };
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return { ok: true, data: [] };
    if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
      throw error;
    }
    return { ok: false };
  }
}
