import { apiFetch } from "../../services/api";

/**
 * Clients for extra payments (off-cycle lines, epic 28 stories 7–12): one
 * employee's one-off pay or recovery in the salary month. The BE owns every
 * money rule — sign, acknowledgment, duplicates, the salary-month-only add,
 * the lock and the run-in-progress refusals — and writes its refusals as
 * product copy, which the console shows verbatim.
 */

export interface RepeatSummary {
  /** The group's last month (Applied or Staged). */
  lastMonth: string;
  stagedLeft: number;
  nextStagedMonth: string | null;
}

export interface OffCycleLineView {
  id: string;
  membershipId: string;
  /** Null when the BE could not read the names (the line still renders). */
  employeeName: string | null;
  employeeUserId: string | null;
  month: string;
  label: string;
  /** Signed number: positive earning, negative recovery. */
  amount: number;
  /** `wage` = salary owed from an earlier month (PF applies); `bonus` otherwise. */
  tag: "wage" | "bonus";
  status: "staged" | "applied";
  acknowledged: boolean;
  repeatGroupId: string | null;
  repeatSummary: RepeatSummary | null;
  employeeLeftOn: string | null;
  /** One plain sentence when the salary run will skip this Staged line.
   *  Optional: an older BE sends none. */
  runSkipReason?: string | null;
  /** For an Applied recovery: what its payslip deducted (positive). */
  recoveredAmount: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface ExtraCreateBody {
  membershipId: string;
  month: string;
  label: string;
  amount: number;
  tag: "wage" | "bonus";
  acknowledged: boolean;
  repeatMonths?: number;
}

export interface ExtraUpdateBody {
  /** Moves the line to the right employee (the wrong-employee remedy). */
  membershipId?: string;
  label?: string;
  amount?: number;
  tag?: "wage" | "bonus";
  acknowledged?: boolean;
}

const BASE = "/api/v1/payroll/off-cycle-lines";

/** The month's lines (uncapped when a month is given), optionally one employee's. */
export function fetchExtras(
  token: string,
  month: string,
  membershipId?: string,
  signal?: AbortSignal,
): Promise<OffCycleLineView[]> {
  const params = new URLSearchParams({ month });
  if (membershipId !== undefined) params.set("membershipId", membershipId);
  return apiFetch<OffCycleLineView[]>(`${BASE}?${params.toString()}`, {
    headers: { Authorization: `Bearer ${token}` },
    signal,
  });
}

/** Add one line, or a repeat (`repeatMonths`) answered as `{ lines }`. The
 *  key makes a retried save land once (the BE's idempotency interceptor). */
export function createExtra(
  token: string,
  body: ExtraCreateBody,
  idempotencyKey: string,
  signal?: AbortSignal,
): Promise<OffCycleLineView | { lines: OffCycleLineView[] }> {
  return apiFetch<OffCycleLineView | { lines: OffCycleLineView[] }>(BASE, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      "x-idempotency-key": idempotencyKey,
    },
    body: JSON.stringify(body),
    signal,
  });
}

export function updateExtra(
  token: string,
  id: string,
  body: ExtraUpdateBody,
  signal?: AbortSignal,
): Promise<OffCycleLineView> {
  return apiFetch<OffCycleLineView>(`${BASE}/${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
}

/** 204 on success; 404 when it is already gone. */
export function cancelExtra(token: string, id: string, signal?: AbortSignal): Promise<void> {
  return apiFetch<void>(`${BASE}/${encodeURIComponent(id)}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
    signal,
  });
}

/** Cancels a repeat's Staged lines; Applied ones stay. 404 = already cancelled. */
export function cancelRepeatGroup(
  token: string,
  groupId: string,
  signal?: AbortSignal,
): Promise<void> {
  return apiFetch<void>(`${BASE}/repeat-groups/${encodeURIComponent(groupId)}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
    signal,
  });
}
