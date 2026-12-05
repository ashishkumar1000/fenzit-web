import type { DayStatusLite } from "./employeeProfileApi";

/**
 * The Salary tab's "how the days were counted" table: one row per date of
 * the payslip's wage period, read from live attendance. It explains the
 * slip; it does not recompute it (the slip's own totals stay the money).
 */

export interface BreakupRow {
  date: string;
  what: string;
  counts: string;
  /** Absent days are the ones deducted; the table marks them. */
  lop: boolean;
}

export interface PayslipBreakup {
  month: string;
  slipLopDays: number;
  tableLopDays: number;
  rows: BreakupRow[];
}

export function breakupRow(day: DayStatusLite, joinedOn: string | null): BreakupRow {
  const date = day.workDate;
  const row = (what: string, counts: string, lop = false): BreakupRow => ({
    date,
    what,
    counts,
    lop,
  });
  if (joinedOn !== null && date < joinedOn) return row("Before joining", "Not payable");
  switch (day.status) {
    case "not_tracked":
      return row("Before attendance tracking started", "Paid, pending correction");
    case "weekly_off":
      return row("Weekly off", "Paid");
    case "holiday":
      return row(day.holidayName ? `Holiday: ${day.holidayName}` : "Holiday", "Paid");
    case "worked_on_holiday":
      return row("Worked on a holiday or weekly off", "Paid");
    case "leave":
    case "half_day_leave":
      return row(
        day.status === "leave" ? "Approved leave" : "Half-day leave",
        day.leaveCredit > 0 ? "Paid leave" : "Deducted if the leave is unpaid",
      );
    case "present":
      return row("Present", "Paid");
    case "half_day":
      return row("Half day", "Paid");
    case "checkout_missing":
      return row("Checked in, no check-out", "Paid, pending correction");
    case "absent":
      return row("Absent, no check-in", "Loss of pay (1 day deducted)", true);
    default:
      return row("Not yet recorded", "Not counted yet");
  }
}

export function buildBreakup(
  month: string,
  slipLopDays: number,
  days: DayStatusLite[],
  joinedOn: string | null,
): PayslipBreakup {
  const rows = days.map((day) => breakupRow(day, joinedOn));
  return {
    month,
    slipLopDays,
    tableLopDays: rows.filter((r) => r.lop).length,
    rows,
  };
}

export interface BreakupGroup {
  /** "1–7 Nov", "8 Nov", or "28 Oct–3 Nov" across a month edge. */
  dates: string;
  /** "Sun–Sat" or "Sun". */
  days: string;
  what: string;
  counts: string;
  lop: boolean;
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAY_MS = 86_400_000;

const utc = (iso: string): Date => new Date(`${iso}T00:00:00Z`);
const dayMonth = (iso: string): string =>
  `${utc(iso).getUTCDate()} ${MONTHS[utc(iso).getUTCMonth()]}`;

/** Runs of consecutive dates with the same label and outcome read as one line.
 *  Rows must be in date order, as the day-statuses endpoint returns them. */
export function groupBreakup(rows: BreakupRow[]): BreakupGroup[] {
  const runs: BreakupRow[][] = [];
  for (const row of rows) {
    const run = runs[runs.length - 1];
    const prev = run?.[run.length - 1];
    const next =
      prev !== undefined && utc(row.date).getTime() - utc(prev.date).getTime() === DAY_MS;
    if (
      run !== undefined &&
      prev !== undefined &&
      next &&
      prev.what === row.what &&
      prev.counts === row.counts
    ) {
      run.push(row);
    } else {
      runs.push([row]);
    }
  }
  return runs.map((run) => {
    const first = run[0];
    const last = run[run.length - 1];
    const sameMonth = utc(first.date).getUTCMonth() === utc(last.date).getUTCMonth();
    const dates =
      run.length === 1
        ? dayMonth(first.date)
        : sameMonth
          ? `${utc(first.date).getUTCDate()}–${dayMonth(last.date)}`
          : `${dayMonth(first.date)}–${dayMonth(last.date)}`;
    const wd = (r: BreakupRow): string => WEEKDAYS[utc(r.date).getUTCDay()];
    const days =
      run.length === 1 ? wd(first) : run.length > 7 ? "All days" : `${wd(first)}–${wd(last)}`;
    return {
      dates,
      days,
      what: first.what,
      counts: first.lop
        ? `Loss of pay (${run.length} ${run.length === 1 ? "day" : "days"} deducted)`
        : first.counts,
      lop: first.lop,
    };
  });
}
