import { redirect } from "react-router";
import { clearSession } from "../../services/session";
import { isAuthError } from "./adminLoader";
import { fetchMembers, type MemberRow } from "./companyApi";
import { settle, type Slice } from "./slice";
import { fetchCurrentMonthStatus, fetchMonthStatus } from "./payrollApi";
import type { PayrollMonthStatusView } from "./payrollViews";
import {
  fetchMonthLock,
  fetchPayrollAudit,
  fetchRunOverrides,
  fetchRuns,
  type AuditEntryView,
  type LockView,
  type PayrollRunView,
  type RunOverrideRowView,
} from "./payrollRunApi";
import type { PayrollTab } from "./payrollLoaders";

/**
 * The runs/audit tabs' data. One GET /payroll/runs serves both the month's
 * run lookup and the history (the BE answers the newest 50); the month is the
 * BE's salary month (`runnableMonth`) — the web never decides it and never
 * reads its own clock. `?month=` opens a past month read-only from History.
 * The lock confirmation is fetched only when the month status says the month
 * is locked (the BE 404s an unlocked one by contract, and the month status
 * already carries the plain `locked` flag). Extra payments have their own tab
 * (extrasLoaders.ts); this tab reads only the month status's staged count.
 */

export type PayrollRunTabData =
  | {
      state: "ok";
      tab: "runs";
      month: string;
      /** The salary month the company is on — always the BE's answer. */
      salaryMonth: string;
      /** The month was asked for by `?month=` and is not the salary month. */
      viewingOther: boolean;
      monthStatus: Slice<PayrollMonthStatusView>;
      /** The chosen month's newest run, or null when it never ran. */
      run: PayrollRunView | null;
      /** That run is still "running" past the stale window — offer the
       *  reclaiming re-run. */
      runStale: boolean;
      history: PayrollRunView[];
      lock: Slice<LockView | null>;
      /** The team for the override dialog. */
      members: Slice<MemberRow[]>;
      /** The month's statutory overrides, for the dialog's review list. */
      overrides: Slice<RunOverrideRowView[]>;
    }
  | {
      state: "ok";
      tab: "audit";
      entries: Slice<AuditEntryView[]>;
      members: Slice<MemberRow[]>;
    };

const MONTH_SHAPE = /^\d{4}-(?:0[1-9]|1[0-2])$/;

/** A run still "running" past this long means the executor died — the
 *  BE's stale reclaim fires when the month is re-POSTed. Computed in the
 *  loader: render stays free of clock reads. */
const STALE_RUNNING_MS = 15 * 60 * 1000;

/** Shared failure shape for the run tabs (the page loader's own catch
 *  handles session loss above this). */
export type RunTabFail = { state: "failed"; tab: PayrollTab };

export async function loadRunsTab(
  request: Request,
  token: string,
  tab: PayrollTab,
): Promise<PayrollRunTabData | RunTabFail> {
  const requested = new URL(request.url).searchParams.get("month") ?? "";
  try {
    // The salary month comes from the BE (SR8/SNR1); the history is the other
    // independent read. A failed salary-month read must never guess a month.
    const [current, history] = await Promise.all([
      settle(() => fetchCurrentMonthStatus(token, request.signal)),
      fetchRuns(token, request.signal),
    ]);
    if (!current.ok) return { state: "failed", tab };
    const salaryMonth = current.data.runnableMonth;
    // The BE owns the month; a malformed answer must never become the page's
    // month (it would address a garbage run/lock path).
    if (!MONTH_SHAPE.test(salaryMonth)) return { state: "failed", tab };
    const month = MONTH_SHAPE.test(requested) ? requested : salaryMonth;
    const viewingOther = month !== salaryMonth;
    const run = history.find((r) => r.month === month) ?? null;
    const runStale =
      run !== null &&
      run.status === "running" &&
      run.startedAt !== null &&
      Date.now() - new Date(run.startedAt).getTime() > STALE_RUNNING_MS;
    const [monthStatus, members, overrides] = await Promise.all([
      month === salaryMonth
        ? Promise.resolve({ ok: true as const, data: current.data })
        : settle(() => fetchMonthStatus(token, month, request.signal)),
      settle(() => fetchMembers(token, request.signal)),
      settle(() => fetchRunOverrides(token, month, {}, request.signal)),
    ]);
    // The lock read is gated on the month-status flag: the BE's contract is a
    // 404 for an unlocked month, so calling it unconditionally only logs a
    // console error on every Runs load. A failed status read leaves the lock
    // unknown; an unlocked (or legacy, flag-less) month needs no lock view.
    const lock: Slice<LockView | null> = !monthStatus.ok
      ? { ok: false }
      : monthStatus.data.locked === true
        ? await settle(() => fetchMonthLock(token, month, request.signal))
        : { ok: true, data: null };
    return {
      state: "ok",
      tab: "runs",
      month,
      salaryMonth,
      viewingOther,
      monthStatus,
      run,
      runStale,
      history,
      lock,
      members,
      overrides: overrides.ok ? { ok: true, data: overrides.data.overrides } : { ok: false },
    };
  } catch (error) {
    return runTabFailure(error, request, tab);
  }
}

export async function loadAuditTab(
  request: Request,
  token: string,
  tab: PayrollTab,
): Promise<PayrollRunTabData | RunTabFail> {
  try {
    const [entries, members] = await Promise.all([
      settle(() => fetchPayrollAudit(token, request.signal)),
      settle(() => fetchMembers(token, request.signal)),
    ]);
    return { state: "ok", tab: "audit", entries, members };
  } catch (error) {
    return runTabFailure(error, request, tab);
  }
}

/** Session loss redirects (the outer loader's contract), aborts stay quiet,
 *  anything else is the tab's failed state. */
function runTabFailure(error: unknown, request: Request, tab: PayrollTab): RunTabFail {
  if (error instanceof Response) throw error;
  if (isAuthError(error)) {
    clearSession();
    throw redirect("/login");
  }
  if (request.signal.aborted) throw error;
  return { state: "failed", tab };
}
