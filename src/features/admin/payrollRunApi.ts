import { ApiError, apiFetch } from "../../services/api";

/**
 * Clients for the payroll RUN surfaces (epic 23, stories 6/7/9 — all
 * shipped, all `payroll.config`, company admin alone). Types here mirror
 * the BE's views exactly; the money fields arrive as 2dp text and stay
 * text until render. Extra payments (off-cycle lines) live in extrasApi.ts.
 */

/** ── Run lifecycle (23-6) ─────────────────────────────────────────────── */

export type PayrollRunStatus = "queued" | "running" | "completed" | "failed";

/** The run engine's skip codes. The web only links the two it can fix. */
export type RunSkipReason =
  "missing_join_date" | "not_configured" | "empty_window" | "never_enrolled";

export interface RunSkip {
  employee: string;
  /** The skipped member's stable user id. Only this id is trusted; a run
   *  stored before it was added has none, and gets no link rather than a
   *  guess by display name. */
  userId?: string;
  /** missing_join_date | not_configured | empty_window | never_enrolled. */
  reason: RunSkipReason;
  /** The BE's own plain-English sentence — rendered verbatim. */
  detail: string;
}

export interface RunSummary {
  month: string;
  employees: number;
  payslips: number;
  /** The money this run paid, summed from the payslips it created. An
   *  all-skipped run reports "0.00" totals (it paid nothing); absent or null
   *  only for a run stored before totals were recorded. */
  totals?: {
    /** What the employees are actually paid — the figure the approve and
     *  lock dialogs show the owner. */
    netPay: string;
    grossEarnings: string;
    totalDeductions: string;
  } | null;
  skips: RunSkip[];
  warnings: string[];
  offCycle: {
    staged: number;
    applied: number;
    orphaned: Array<{ employee: string; label: string; amount: string }>;
  };
  recovery: {
    outstandingBefore: string;
    outstandingAfter: string;
    raisedThisRun: string;
  };
  // The BE also stores the month's policy in the summary (divisor /
  // cutoff_day / pay_date, snake_case, omitted on the zero-employee path) —
  // the page takes that copy from the month status instead, so the fields
  // stay unmirrored here.
  /** Only the zero-employee completion carries this marker. */
  status?: "no_employees";
}

export interface PayrollRunView {
  id: string;
  month: string;
  status: PayrollRunStatus;
  summary: RunSummary | null;
  errorMessage: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  /** The owner's approval of this run (28-19); null while unapproved. */
  approvedBy?: string | null;
  approvedByName?: string | null;
  approvedAt?: string | null;
  /** The company has locked this run's month (the list and status reads answer it). */
  monthLocked?: boolean;
}

/** Trigger one month's run. The BE answers 202 with the queued (or
 *  idempotently re-served in-flight) run; failures are terminal-and-
 *  retryable by posting the same month again. */
export function triggerRun(
  token: string,
  month: string,
  signal?: AbortSignal,
): Promise<PayrollRunView> {
  return apiFetch<PayrollRunView>("/api/v1/payroll/runs", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ month }),
    signal,
  });
}

export function fetchRuns(token: string, signal?: AbortSignal): Promise<PayrollRunView[]> {
  return apiFetch<PayrollRunView[]>("/api/v1/payroll/runs", {
    headers: { Authorization: `Bearer ${token}` },
    signal,
  });
}

/** The owner approves the month's latest completed run (28-19). Idempotent. */
export function approveRun(
  token: string,
  runId: string,
  signal?: AbortSignal,
): Promise<PayrollRunView> {
  return apiFetch<PayrollRunView>(`/api/v1/payroll/runs/${encodeURIComponent(runId)}/approve`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({}),
    signal,
  });
}

/** ── Lock (23-7) ──────────────────────────────────────────────────────── */

export interface LockView {
  month: string;
  lockedAt: string;
  lockedBy: string;
  confirmation: {
    statement: string;
    permanence: string;
    remedy: string;
    /** Never read (28-15): a lock is refused while a line is staged, so
     *  this list is always empty. Optional so a later BE can drop it. */
    stagedOffCycleLines?: Array<{ employee: string; label: string; amount: string; tag: string }>;
  };
}

/** Permanently lock a completed month. There is no unlock. */
export function lockMonth(token: string, month: string, signal?: AbortSignal): Promise<LockView> {
  return apiFetch<LockView>(`/api/v1/payroll/months/${encodeURIComponent(month)}/lock`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({}),
    signal,
  });
}

/** The confirmation of an already-locked month; 404 while unlocked. */
export function fetchMonthLock(
  token: string,
  month: string,
  signal?: AbortSignal,
): Promise<LockView | null> {
  return apiFetch<LockView>(`/api/v1/payroll/months/${encodeURIComponent(month)}/lock`, {
    headers: { Authorization: `Bearer ${token}` },
    signal,
  }).catch((error: unknown) => {
    // The BE 404s an unlocked month — that is an answer, not a failure.
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  });
}

/** ── Statutory override (23-6/23-9) ───────────────────────────────────── */

export interface RunOverrideView {
  month: string;
  field: "pf_employee" | "esi_employee" | "tds";
  amount: string;
  updatedAt: string;
}

/** The employee rides the PATH (user id — memberships.user_id), the amount
 *  is digits-only money text, and the employer-liability acknowledgment
 *  must be literal true. */
export function saveRunOverride(
  token: string,
  userId: string,
  body: {
    month: string;
    field: "pf_employee" | "esi_employee" | "tds";
    amount: string;
    acknowledgedLiability: boolean;
  },
  signal?: AbortSignal,
): Promise<RunOverrideView> {
  return apiFetch<RunOverrideView>(
    `/api/v1/payroll/employees/${encodeURIComponent(userId)}/run-override`,
    {
      method: "PUT",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal,
    },
  );
}

/** One override row for the month's review list: who, which amount, and
 *  when it was last set. `userId` is null only for a membership that no
 *  longer exists (the override outlived it). */
export interface RunOverrideRowView {
  userId: string | null;
  employeeName: string;
  employeeCode: string | null;
  field: "pf_employee" | "esi_employee" | "tds";
  amount: string;
  updatedAt: string;
}

export interface RunOverrideList {
  month: string;
  overrides: RunOverrideRowView[];
}

/** The month's overrides — every employee, every amount type, so the dialog
 *  can show what is already changed before adding another. */
export function fetchRunOverrides(
  token: string,
  month: string,
  filters: { userId?: string; field?: "pf_employee" | "esi_employee" | "tds" } = {},
  signal?: AbortSignal,
): Promise<RunOverrideList> {
  const params = new URLSearchParams({ month });
  if (filters.userId !== undefined) params.set("userId", filters.userId);
  if (filters.field !== undefined) params.set("field", filters.field);
  return apiFetch<RunOverrideList>(`/api/v1/payroll/run-overrides?${params.toString()}`, {
    headers: { Authorization: `Bearer ${token}` },
    signal,
  });
}

/** Remove one override: the month returns to the company rule. Idempotent
 *  (204 whether or not a row was there). */
export function clearRunOverride(
  token: string,
  userId: string,
  month: string,
  field: "pf_employee" | "esi_employee" | "tds",
  signal?: AbortSignal,
): Promise<void> {
  const params = new URLSearchParams({ month, field });
  return apiFetch<void>(
    `/api/v1/payroll/employees/${encodeURIComponent(userId)}/run-override?${params.toString()}`,
    { method: "DELETE", headers: { Authorization: `Bearer ${token}` }, signal },
  );
}

/** ── Audit (23-7) ─────────────────────────────────────────────────────── */

export interface AuditEntryView {
  id: string;
  createdAt: string;
  actorId: string;
  action: string;
  targetUserId: string | null;
  details: Record<string, unknown>;
}

export function fetchPayrollAudit(token: string, signal?: AbortSignal): Promise<AuditEntryView[]> {
  return apiFetch<AuditEntryView[]>("/api/v1/payroll/audit", {
    headers: { Authorization: `Bearer ${token}` },
    signal,
  });
}
