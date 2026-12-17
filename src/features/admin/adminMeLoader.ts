import { redirect, type LoaderFunctionArgs } from "react-router";
import { ApiError } from "../../services/api";
import { clearSession } from "../../services/session";
import { requireConsoleRole } from "./adminLoader";
import type { LeaveRow } from "./companyApi";
import {
  fetchMyLeave,
  fetchMyMonthly,
  fetchMySummary,
  type MeMonthSummary,
  type MeSummary,
} from "./meApi";
import { istToday } from "./format";
import { settle, type Slice } from "./slice";

/** Keep a slice only when the body actually carries what the page reads. A
 *  body that throws on inspection fails the slice too: one wrong section must
 *  not take the whole page down. A malformed 200 is an unavailable read, not
 *  a disabled feature. */
function shaped<T>(slice: Slice<T>, carries: (data: T) => boolean): Slice<T> {
  if (!slice.ok) return slice;
  try {
    return carries(slice.data) ? slice : { ok: false, failure: { kind: "unavailable" } };
  } catch {
    return { ok: false, failure: { kind: "unavailable" } };
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isText(value: unknown): value is string {
  return typeof value === "string" && value.trim() !== "";
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isNullableString(value: unknown): boolean {
  return value === null || typeof value === "string";
}

function isNullableNumber(value: unknown): boolean {
  return value === null || isFiniteNumber(value);
}

function isNumberList(value: unknown): boolean {
  return Array.isArray(value) && value.every(isFiniteNumber);
}

const MONTH_COUNTS = [
  "daysWorked",
  "halfDays",
  "lateCount",
  "leave",
  "weeklyOffs",
  "holidays",
  "workedOnHoliday",
  "absent",
  "checkoutMissing",
] as const;

/** The month card reads both window dates, every count, the weekly-off list
 *  and each holiday pill's date and name. Anything else is a failed read. */
function isMonthPayload(data: MeMonthSummary): boolean {
  const raw: unknown = data;
  if (!isRecord(raw)) return false;
  if (!isText(raw.from) || !isText(raw.to)) return false;
  if (!isRecord(raw.summary)) return false;
  const summary = raw.summary;
  if (!MONTH_COUNTS.every((key) => isFiniteNumber(summary[key]))) return false;
  if (!isNumberList(raw.weeklyOffs)) return false;
  if (!Array.isArray(raw.upcomingHolidays)) return false;
  return raw.upcomingHolidays.every(
    (holiday) => isRecord(holiday) && isText(holiday.holidayDate) && isText(holiday.holidayName),
  );
}

/** The attendance card reads these summary fields directly; a partial body
 *  must fail the card, not render `NaN` or `undefined`. */
function isSummaryPayload(data: MeSummary): boolean {
  const raw: unknown = data;
  if (!isRecord(raw)) return false;
  if (
    !isNullableString(raw.officeName) ||
    !isNullableString(raw.startTime) ||
    !isNullableString(raw.endTime) ||
    !isNullableNumber(raw.lateCutOffMinutes) ||
    !isNumberList(raw.weeklyOffDays) ||
    !isNullableNumber(raw.officeLatitude) ||
    !isNullableNumber(raw.officeLongitude) ||
    !isNullableNumber(raw.officeRadius)
  ) {
    return false;
  }
  if (raw.today !== null) {
    if (!isRecord(raw.today)) return false;
    const today = raw.today;
    if (
      typeof today.isHoliday !== "boolean" ||
      !isNullableString(today.holidayName) ||
      typeof today.isWeeklyOff !== "boolean" ||
      !isNullableString(today.leaveState) ||
      typeof today.isWorkingDay !== "boolean"
    ) {
      return false;
    }
  }
  if (raw.todayRecord !== null) {
    if (!isRecord(raw.todayRecord)) return false;
    const record = raw.todayRecord;
    if (
      !isNullableString(record.checkinAt) ||
      !isNullableString(record.checkoutAt) ||
      !isNullableNumber(record.workedMinutes) ||
      typeof record.isLate !== "boolean" ||
      !isNullableNumber(record.lateMinutes)
    ) {
      return false;
    }
    // No covering office rule sends lateMinutes: null with isLate: false; a
    // late record with no minutes is inconsistent, so don't render "null min".
    if (record.isLate && !isFiniteNumber(record.lateMinutes)) return false;
  }
  return true;
}

/** The leave card reads these row fields. */
function isLeaveRows(data: unknown): boolean {
  return (
    Array.isArray(data) &&
    data.every(
      (row) =>
        isRecord(row) &&
        isText(row.startDate) &&
        isText(row.endDate) &&
        isText(row.part) &&
        isText(row.status) &&
        isFiniteNumber(row.workingDays) &&
        isFiniteNumber(row.totalDays),
    )
  );
}

/** 403 on an own-scope slice is a product gate or permission refusal, not a
 *  dead session. Only a 401 clears the sign-in. */
const SLICE_POLICY = { keep403: true } as const;

/** The Me section's profile line — the caller's own /users/me row, which the
 *  loader already fetched for the role gate. No members read here: GET
 *  /members needs member.read, which employees and viewers do not hold. */
export interface MeProfile {
  name: string | null;
  email: string | null;
  countryCode: string;
  phoneNumber: string;
  employeeCode: string | null;
  role: string | null;
  status: string | null;
}

export type MeData =
  | {
      state: "ok";
      me: MeProfile;
      summary: Slice<MeSummary>;
      month: Slice<MeMonthSummary>;
      leave: Slice<LeaveRow[]>;
    }
  | { state: "failed" };

/**
 * Loader for /admin/me — an employee's (or viewer's) own section. Only
 * own-scope endpoints are called, so the page cannot show anyone else's data.
 * The job panels moved to the shared jobs page (adminJobsLoader); Me keeps
 * attendance, the month summary and leave.
 */
export async function adminMeLoader({ request }: LoaderFunctionArgs): Promise<MeData> {
  // Old Me-page report and rejected deep links: those panels moved to the
  // shared jobs page (2026-11-14 tabs), so carry the address over instead of
  // silently ignoring it.
  const old = new URL(request.url).searchParams;
  if (old.has("range") || old.has("rejectedCursor")) {
    const carried = new URLSearchParams(old);
    carried.set("tab", carried.has("rejectedCursor") ? "rejected" : "report");
    throw redirect(`/admin/company/jobs?${carried.toString()}`);
  }
  try {
    const { token, me } = await requireConsoleRole(request, ["member"]);
    const today = istToday();
    const from = `${today.slice(0, 7)}-01`;
    const [summaryRead, monthRead, leaveRead] = await Promise.all([
      settle(() => fetchMySummary(token, request.signal), SLICE_POLICY),
      settle(() => fetchMyMonthly(token, from, today, request.signal), SLICE_POLICY),
      settle(async () => (await fetchMyLeave(token, request.signal)).data, SLICE_POLICY),
    ]);
    // An empty 200 is an error, not an empty month or an empty list: without
    // the fields the page reads, the section cannot be drawn, so the slice
    // reads as failed rather than rendering zeros, NaN or undefined.
    const summary = shaped(summaryRead, isSummaryPayload);
    const month = shaped(monthRead, isMonthPayload);
    const leave = shaped(leaveRead, isLeaveRows);
    return {
      state: "ok",
      me: {
        name: me.name,
        email: me.email,
        countryCode: me.countryCode ?? "+91",
        phoneNumber: me.phoneNumber ?? "",
        employeeCode: me.employeeCode,
        role: me.role,
        status: me.status,
      },
      summary,
      month,
      leave,
    };
  } catch (error) {
    // A redirect thrown deeper down (wrong role, dead session) is navigation.
    if (error instanceof Response) throw error;
    // Only a 401 ends the sign-in. A 403 on an own-scope slice was settled
    // above; a stray 403 from elsewhere is not proof the session died.
    if (error instanceof ApiError && error.status === 401) {
      clearSession();
      throw redirect("/login");
    }
    if (request.signal.aborted) throw error;
    return { state: "failed" };
  }
}
