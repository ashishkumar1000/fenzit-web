import { isPayTracked } from "./payPickers";
import { fetchMembers, type MemberRow } from "./companyApi";
import { fetchExtras, type OffCycleLineView } from "./extrasApi";
import { fetchCurrentMonthStatus, fetchMonthStatus } from "./payrollApi";
import { settle, type Slice } from "./slice";

/**
 * The Extra Payments tab's data (28-13). The salary month is the BE's
 * answer; the web never reads its own clock. `?month=` views another month
 * (a malformed one falls back silently), `?employee=<userId>` filters to one
 * employee. The month's lines are read once for the whole company and
 * filtered here, so the filtered and the full totals come from one read.
 */

export interface ExtrasTabData {
  state: "ok";
  tab: "extras";
  month: string;
  salaryMonth: string;
  /** The viewed month is locked (unknown reads as unlocked: the BE refuses). */
  monthLocked: boolean;
  /** The rows shown (filtered to the employee when there is a filter). */
  lines: Slice<OffCycleLineView[]>;
  /** The whole month, for "Open the existing line" across the filter. */
  allLines: OffCycleLineView[];
  members: Slice<MemberRow[]>;
  filter: MemberRow | null;
  employeeNotFound: boolean;
}

export type ExtrasTabResult = ExtrasTabData | { state: "failed"; tab: "extras" };

const MONTH_SHAPE = /^\d{4}-(?:0[1-9]|1[0-2])$/;

/** A person the tab can filter to: tracked (not the owner), active or parked. */
export function isFilterable(member: MemberRow): boolean {
  return isPayTracked(member) && (member.status === "active" || member.status === "deactivated");
}

export async function loadExtrasTab(request: Request, token: string): Promise<ExtrasTabResult> {
  const url = new URL(request.url);
  const signal = request.signal;
  const [current, members] = await Promise.all([
    settle(() => fetchCurrentMonthStatus(token, signal)),
    settle(() => fetchMembers(token, signal)),
  ]);
  if (!current.ok || !MONTH_SHAPE.test(current.data.runnableMonth)) {
    return { state: "failed", tab: "extras" };
  }
  const salaryMonth = current.data.runnableMonth;
  const requested = url.searchParams.get("month") ?? "";
  const month = MONTH_SHAPE.test(requested) ? requested : salaryMonth;
  const [all, status] = await Promise.all([
    settle(() => fetchExtras(token, month, undefined, signal)),
    month === salaryMonth
      ? Promise.resolve({ ok: true as const, data: current.data })
      : settle(() => fetchMonthStatus(token, month, signal)),
  ]);
  const employeeId = url.searchParams.get("employee") ?? "";
  const filter =
    employeeId !== "" && members.ok
      ? (members.data.find((m) => m.userId === employeeId && isFilterable(m)) ?? null)
      : null;
  // Filter on the membership id: `employeeUserId` is null when the BE's
  // names read fails, the membership id never is.
  const lines: Slice<OffCycleLineView[]> =
    all.ok && filter !== null
      ? { ok: true, data: all.data.filter((line) => line.membershipId === filter.membershipId) }
      : all;
  return {
    state: "ok",
    tab: "extras",
    month,
    salaryMonth,
    monthLocked: status.ok ? status.data.locked : false,
    lines,
    allLines: all.ok ? all.data : [],
    members,
    filter,
    employeeNotFound: employeeId !== "" && filter === null,
  };
}
