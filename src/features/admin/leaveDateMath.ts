import type { LeaveRow } from "./companyApi";
import { isWeeklyOffDate, type WeeklyOffDefault } from "./holidaysMath";

/** A holiday as the calendar math needs it: date plus optional scope. */
export interface OffDayHoliday {
  date: string;
  scope?: string | null;
}

/** The tenant calendar inputs for off-day math. `weeklyOffDefaults` null is
 *  "overview unavailable" → Sat/Sun fallback; an empty array is "this tenant
 *  has no weekly-off rule" (no fallback). */
export type WorkingCalendar = {
  weeklyOffDefaults?: WeeklyOffDefault[] | null;
  holidays?: ReadonlyArray<OffDayHoliday>;
};

/** Only all-office holidays are treated as off for the calendar-wide math.
 *  Office-scoped holidays cannot be matched to a row's officeId here (the
 *  leave list carries officeName only), so they stay counted — the same
 *  approximation documented for clipped/partially-revoked rows. */
function isAllScopeHoliday(holiday: OffDayHoliday): boolean {
  return holiday.scope === undefined || holiday.scope === null || holiday.scope === "all";
}

/** Whether `date` is a non-working day for the tenant calendar. */
export function isOffDate(
  date: string,
  weeklyOffDefaults: WeeklyOffDefault[] | null = null,
  holidays: ReadonlyArray<OffDayHoliday> = [],
): boolean {
  if (holidays.some((holiday) => isAllScopeHoliday(holiday) && holiday.date === date)) {
    return true;
  }
  if (weeklyOffDefaults === null) {
    const weekday = weekdayOf(date);
    return weekday === 0 || weekday === 6;
  }
  return isWeeklyOffDate(weeklyOffDefaults, date);
}

/**
 * Pure date math for the Leave calendar tab — all functions take and return
 * tenant-local ISO dates ("YYYY-MM-DD") or months ("YYYY-MM"), never Date
 * objects on their surfaces, so every answer is testable without a locale
 * or timezone in play. Month arithmetic runs in UTC space, which is safe
 * because the inputs are plain calendar labels, not instants.
 */

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const MONTH_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

/** The viewer's local today as an ISO date. The console runs in the owner's
 *  browser — the same clock the tenant keeps — so local is the honest
 *  "today"; the backend never hands the list response a server date. */
export function localIsoToday(): string {
  return localIsoDate(new Date());
}

/** The viewer's local calendar day of an instant, as an ISO date — the same
 *  local clock localIsoToday reads, applied to a wire timestamp, so a
 *  "requested on" line shows the day the filer's clock said, not the UTC
 *  day an ISO string slices into. */
export function localIsoDate(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

export function isMonth(value: string): boolean {
  return /^\d{4}-(?:0[1-9]|1[0-2])$/.test(value);
}

/** Short month key used by the schedule filters: 01..12. */
export function isShortMonth(value: string): boolean {
  return /^(?:0[1-9]|1[0-2])$/.test(value);
}

function parts(month: string): { year: number; month: number } {
  return { year: Number(month.slice(0, 4)), month: Number(month.slice(5, 7)) };
}

function isoOf(year: number, month: number, day: number): string {
  const m = String(month).padStart(2, "0");
  const d = String(day).padStart(2, "0");
  return `${year}-${m}-${d}`;
}

/** The month's first and last day — the 27-1 window a month query sends. */
export function monthBounds(month: string): { from: string; to: string } {
  const { year, month: m } = parts(month);
  const lastDay = new Date(Date.UTC(year, m, 0)).getUTCDate();
  return { from: isoOf(year, m, 1), to: isoOf(year, m, lastDay) };
}

/** The month's grid cells, Sunday-first: leading `null`s pad the first
 *  week, then one entry per real day — the calendar grid renders these
 *  directly. */
export function monthCells(month: string): Array<{ date: string; day: number } | null> {
  const year = Number(month.slice(0, 4));
  const monthIndex = Number(month.slice(5, 7));
  const lastDay = new Date(Date.UTC(year, monthIndex, 0)).getUTCDate();
  const lead = new Date(Date.UTC(year, monthIndex - 1, 1)).getUTCDay();
  const cells: Array<{ date: string; day: number } | null> = [];
  for (let blank = 0; blank < lead; blank += 1) cells.push(null);
  for (let day = 1; day <= lastDay; day += 1) {
    const m = String(monthIndex).padStart(2, "0");
    const d = String(day).padStart(2, "0");
    cells.push({ date: `${year}-${m}-${d}`, day });
  }
  return cells;
}

/** "2026-11" ± n months, rolling across years. */
export function shiftMonth(month: string, delta: number): string {
  const { year, month: m } = parts(month);
  const total = year * 12 + (m - 1) + delta;
  return isoOf(Math.floor(total / 12), (total % 12) + 1, 1).slice(0, 7);
}

/** "2026-11" → "November 2026". */
export function monthLabel(month: string): string {
  const { year, month: m } = parts(month);
  return `${MONTH_NAMES[m - 1]} ${year}`;
}

/** "2026-11-17" → "17 Nov". */
export function shortDay(date: string): string {
  const m = Number(date.slice(5, 7));
  return `${Number(date.slice(8, 10))} ${MONTH_SHORT[m - 1] ?? date}`;
}

/** "2026-11-17" → "Nov 17" — the day stepper's chip reads month-first. */
export function monthDay(date: string): string {
  const m = Number(date.slice(5, 7));
  return `${MONTH_SHORT[m - 1] ?? date} ${Number(date.slice(8, 10))}`;
}

/** "2026-11-17" ± n days, rolling across months and years — the day
 *  stepper's walk. UTC math on plain calendar labels, like shiftMonth. */
export function shiftDay(date: string, delta: number): string {
  const next = new Date(
    Date.UTC(
      Number(date.slice(0, 4)),
      Number(date.slice(5, 7)) - 1,
      Number(date.slice(8, 10)) + delta,
    ),
  );
  return next.toISOString().slice(0, 10);
}

/** A request's span in the compact shape the rails and modal carry:
 *  "17–20 Nov" inside one month, "28 Nov – 2 Dec" across months. */
export function shortRange(start: string, end: string): string {
  const startMonth = start.slice(5, 7);
  const endMonth = end.slice(5, 7);
  if (startMonth === endMonth && start.slice(0, 4) === end.slice(0, 4)) {
    return `${Number(start.slice(8, 10))}–${shortDay(end)}`;
  }
  return `${shortDay(start)} – ${shortDay(end)}`;
}

/** Sunday-first weekday of an ISO date: 0 = Sunday … 6 = Saturday. */
export function weekdayOf(date: string): number {
  return new Date(
    Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10))),
  ).getUTCDay();
}

const WEEKDAY_NAMES = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

/** "2026-11-26" → "Thursday" — the holidays rail's row line. */
export function weekdayName(date: string): string {
  return WEEKDAY_NAMES[weekdayOf(date)];
}

/** Whole days from `from` to `to` — negative when `to` is already past.
 *  The timeline's "Starts in N days" and "Back on" lines read it. */
export function daysUntil(from: string, to: string): number {
  const utcOf = (date: string) =>
    Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10)));
  return Math.round((utcOf(to) - utcOf(from)) / 86400000);
}

/** The day after `date` in the tenant calendar. `weeklyOffDefaults` null
 *  degrades to the Sat/Sun fallback; an empty array means no weekly off.
 *  Scans at most 62 days; null means no working day found. */
export function nextWorkingDay(
  date: string,
  weeklyOffDefaults: WeeklyOffDefault[] | null = null,
  holidays: ReadonlyArray<OffDayHoliday> = [],
): string | null {
  let cursor = date;
  for (let steps = 1; steps <= 62; steps += 1) {
    cursor = shiftDay(cursor, 1);
    if (!isOffDate(cursor, weeklyOffDefaults, holidays)) return cursor;
  }
  return null;
}

/** Leave days a request consumes. A half-day touches one working date
 *  (`workingDays` 1) but spends half a day, which is what the balance debits,
 *  so every screen must show 0.5 rather than 1 (audit F-014). */
export function leaveDays(request: Pick<LeaveRow, "part" | "workingDays">): number {
  const half = request.part === "first_half" || request.part === "second_half";
  return half ? request.workingDays * 0.5 : request.workingDays;
}

/** Approved, working dates of one request (day state approved, excluding
 *  tenant off days). Legacy rows with empty `dates[]` are deterministically
 *  rebuilt from their approved span, excluding off days. Used by grid
 *  occupancy, day-modal position and the per-date pulse/breakdown math. */
export function approvedWorkingDates(
  request: LeaveRow,
  weeklyOffDefaults: WeeklyOffDefault[] | null = null,
  holidays: ReadonlyArray<OffDayHoliday> = [],
): string[] {
  if (request.dates.length === 0) {
    if (request.status !== "approved") return [];
    const dates: string[] = [];
    for (let date = request.startDate; date <= request.endDate; date = shiftDay(date, 1)) {
      if (!isOffDate(date, weeklyOffDefaults, holidays)) dates.push(date);
    }
    return dates;
  }
  return request.dates
    .filter((day) => day.state === "approved" && !isOffDate(day.date, weeklyOffDefaults, holidays))
    .map((day) => day.date);
}

/** One request's approved leave days inside `month`, part-weighted (half =
 *  0.5). A full-span all-approved row uses the backend-authoritative
 *  `leaveDays()` (workingDays honours employee overrides and scoped
 *  holidays); clipped/partially-revoked rows count approved working dates
 *  with the tenant defaults/all-scope holidays approximation — never the
 *  raw calendar span. Legacy empty `dates[]` uses the deterministic
 *  approved-span working dates. */
export function approvedLeaveDaysInMonth(
  request: LeaveRow,
  month: string,
  weeklyOffDefaults: WeeklyOffDefault[] | null = null,
  holidays: ReadonlyArray<OffDayHoliday> = [],
): number {
  const { from, to } = monthBounds(month);
  const half = request.part === "first_half" || request.part === "second_half";
  const weight = half ? 0.5 : 1;
  const fullyInside = request.startDate >= from && request.endDate <= to;
  const approvedAll =
    request.dates.length === 0
      ? request.status === "approved"
      : request.dates.every((day) => day.state === "approved");
  if (fullyInside && approvedAll) return leaveDays(request);
  let days = 0;
  for (const date of approvedWorkingDates(request, weeklyOffDefaults, holidays)) {
    if (date < from || date > to) continue;
    days += weight;
  }
  return days;
}

/** The date an employee is back after a request: the next working day after
 *  the last approved working date for full/second-half leave, or the same
 *  date for a first-half leave (they are back that afternoon). Null when no
 *  working day can be found. */
export function leaveReturnDate(
  request: LeaveRow,
  weeklyOffDefaults: WeeklyOffDefault[] | null = null,
  holidays: ReadonlyArray<OffDayHoliday> = [],
): string | null {
  const approved = approvedWorkingDates(request, weeklyOffDefaults, holidays);
  const last = approved.at(-1);
  if (last === undefined) return null;
  if (request.part === "first_half") return last;
  return nextWorkingDay(last, weeklyOffDefaults, holidays);
}

/** One request's position within its approved working dates: 1-based; 0
 *  when the date is not an approved working date of the request. */
export function dayNumberOf(
  request: LeaveRow,
  date: string,
  weeklyOffDefaults: WeeklyOffDefault[] | null = null,
  holidays: ReadonlyArray<OffDayHoliday> = [],
): number {
  return approvedWorkingDates(request, weeklyOffDefaults, holidays).indexOf(date) + 1;
}

/** Expands the page's requests into approved working day cells — only days
 *  whose own state is approved and that are tenant working days. Rows keep
 *  first-seen order. */
export function groupApprovedByDate(
  rows: LeaveRow[],
  weeklyOffDefaults: WeeklyOffDefault[] | null = null,
  holidays: ReadonlyArray<OffDayHoliday> = [],
): Map<string, LeaveRow[]> {
  const byDate = new Map<string, LeaveRow[]>();
  for (const row of rows) {
    for (const date of approvedWorkingDates(row, weeklyOffDefaults, holidays)) {
      const list = byDate.get(date);
      if (list === undefined) byDate.set(date, [row]);
      else if (!list.some((existing) => existing.id === row.id)) list.push(row);
    }
  }
  return byDate;
}
