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
