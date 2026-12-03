import { Link, Form, useActionData, useNavigation, useRevalidator } from "react-router";
// eslint-disable-next-line no-restricted-imports -- effects wire the module run watcher and toast announcements, never server reads
import { useEffect, useRef, useState } from "react";
import { fmtWhen } from "../../format";
import type { adminPayrollAction } from "../../payrollAction";
import { DIVISOR_WORDS, fmtMoney, fmtMonthHead } from "../../payrollFormat";
import type { PayrollMonthStatusView } from "../../payrollViews";
import type { LockView, OffCycleLineView, PayrollRunView } from "../../payrollRunApi";
import { resumePayrollRunWatch, setPayrollRunRevalidator } from "../../payrollRunWatcher";
import type { MemberRow } from "../../companyApi";
import { Spinner } from "../../../../components/ui/Spinner";
import { OverrideControl } from "./OverrideDialog";
import { OffCycleList } from "./OffCycleList";
import { RunsReminder } from "./RunsReminder";
import { RunsLockCard, isRunResult } from "./RunsLockCard";
import styles from "./RunsPanel.module.css";
import { LoadFailed } from "../LoadFailed";

/**
 * The Runs tab: everything about the salary month — the reminder and loose
 * ends before the run, the month's facts and its run button, the run's status
 * and summary, the lock, the month's off-cycle lines (read-only: staging
 * writes need a BE addition), and the company's run history. The month is the
 * backend's salary month; a past month opens from History read-only. The
 * status machine is async on the BE; a manual Refresh revalidates the loader
 * (no polling loop anywhere).
 */

const SKIP_LABELS: Record<string, string> = {
  missing_join_date: "Joining Date Missing",
  not_configured: "Salary Structure Missing",
  empty_window: "No Salary Due",
  never_enrolled: "PF / Other Benefit Not Added",
};

type SliceOf<T> = { ok: true; data: T } | { ok: false };

/** A run still on the BE's async status machine — the watcher's business. */
function isInFlight(run: PayrollRunView | null): run is PayrollRunView {
  return run !== null && (run.status === "queued" || run.status === "running");
}

export function RunsPanel({
  month,
  salaryMonth,
  viewingOther,
  isOwner,
  monthStatus,
  run,
  runStale,
  history,
  lock,
  offCycleLines,
  members,
}: {
  month: string;
  /** The backend's salary month — the one the page runs and locks. */
  salaryMonth: string;
  /** `?month=` asked for a month that is not the salary month. */
  viewingOther: boolean;
  /** True only for the company owner (`/users/me`). */
  isOwner: boolean;
  monthStatus: SliceOf<PayrollMonthStatusView>;
  run: PayrollRunView | null;
  runStale: boolean;
  history: PayrollRunView[];
  lock: SliceOf<LockView | null>;
  offCycleLines: SliceOf<OffCycleLineView[]>;
  members: SliceOf<MemberRow[]>;
}) {
  const revalidator = useRevalidator();
  // The watcher's revalidate closure reads the ref, so the registration (one
  // effect for the whole mount) always reaches the latest revalidator. The
  // write happens in an effect — refs are not touched during render.
  const revalidateRef = useRef(revalidator);
  useEffect(() => {
    revalidateRef.current = revalidator;
  });
  // CAP-9: the module watcher owns the polling; while this page is mounted
  // it revalidates here, so a watched run's outcome lands without a Refresh.
  useEffect(() => {
    setPayrollRunRevalidator(() => {
      if (revalidateRef.current.state === "idle") void revalidateRef.current.revalidate();
    });
    return () => setPayrollRunRevalidator(null);
  }, []);
  // Runs already in flight when this panel loads (a trigger from earlier, a
  // reload mid-run) join the watch from the loader's own data; a run the
  // watcher tracks that came back terminal through a refetch settles here.
  // Deliberate exception to the loader-owned rule: the watcher is the only
  // thing that learns a run finished, because the BE runs it asynchronously
  // and the loader cannot know. It revalidates this route, writes nothing,
  // and is unregistered on unmount (the effect above), so the reads stay the
  // loader's. `run`/`history` are the loader's own answer and the watcher
  // upserts idempotently.
  useEffect(() => {
    resumePayrollRunWatch([run, ...history].filter(isInFlight));
  }, [run, history]);
  if (!monthStatus.ok || !lock.ok || !offCycleLines.ok || !members.ok) {
    return (
      <div className={styles.card}>
        <LoadFailed>We could not load the salary details.</LoadFailed>
      </div>
    );
  }
  const status = monthStatus.data;
  // Loose ends are about the salary month, before a run exists — and only
  // when the month can actually run (otherwise runBlockedReason explains).
  const showLooseEnds =
    !viewingOther && status.canRun && !status.locked && run?.status !== "completed";
  return (
    <div className={styles.stack}>
      <p className={styles.panelLede}>
        Use this page to calculate employee salaries for a month.
        <br />
        You can check salary details, start salary calculations and see the results.
      </p>
      <RunsReminder
        status={status}
        ownerName={status.ownerName}
        isOwner={isOwner}
        month={month}
        viewingOther={viewingOther}
      />
      {showLooseEnds ? <LooseEnds status={status} /> : null}
      <MonthCard
        month={month}
        salaryMonth={salaryMonth}
        viewingOther={viewingOther}
        status={status}
        run={run}
        members={members.data}
      />
      {run !== null ? <RunCard run={run} /> : null}
      {run !== null && runStale ? (
        <div className={styles.card}>
          <p className={styles.hint} role="status">
            Salary calculation has been running for more than 15 minutes.
            <br />
            It may have stopped working.
            <br />
            You can start the salary calculation again. This will start a fresh calculation for the
            month.
          </p>
        </div>
      ) : null}
      {run !== null && run.status === "completed" ? <SummaryCard run={run} /> : null}
      {run !== null && run.status === "failed" && run.errorMessage !== null ? (
        <div className={styles.card}>
          <h2 className={styles.panelTitle}>Salary Calculation Failed</h2>
          <p className={styles.failedCopy} role="alert">
            We could not finish this salary calculation. Start it again to retry. If it keeps
            failing, send us the month and the time it failed.
          </p>
        </div>
      ) : null}
      <RunsLockCard
        month={month}
        status={status}
        run={run}
        lock={lock.data}
        offCycleLines={offCycleLines.data}
        isOwner={isOwner}
        viewingOther={viewingOther}
      />
      <OffCycleList month={month} lines={offCycleLines.data} locked={status.locked} />
      <HistoryCard history={history} chosenMonth={month} salaryMonth={salaryMonth} />
    </div>
  );
}

/** "2 pending leave requests" / "1 pending leave request" / "No pending leave
 *  requests"; the missing check-outs read the same way. */
function LooseEnds({ status }: { status: PayrollMonthStatusView }) {
  const leaves = status.pendingLeaveRequests;
  const checkouts = status.missingCheckouts;
  return (
    <div className={styles.card}>
      <h2 className={styles.panelTitle}>Before you run</h2>
      <ul className={styles.lineItems}>
        <li className={styles.lineItem}>
          {leaves === 0
            ? "No pending leave requests"
            : leaves === 1
              ? "1 pending leave request"
              : `${leaves} pending leave requests`}
        </li>
        <li className={styles.lineItem}>
          {checkouts === 0
            ? "No days with a missing check-out"
            : checkouts === 1
              ? "1 day with a missing check-out"
              : `${checkouts} days with a missing check-out`}
        </li>
      </ul>
    </div>
  );
}

function MonthCard({
  month,
  salaryMonth,
  viewingOther,
  status,
  run,
  members,
}: {
  month: string;
  salaryMonth: string;
  viewingOther: boolean;
  status: PayrollMonthStatusView;
  run: PayrollRunView | null;
  members: MemberRow[];
}) {
  const action = useActionData<typeof adminPayrollAction>();
  const busy = useNavigation().state !== "idle";
  const result = action !== undefined && isRunResult(action, "run-trigger") ? action : null;
  const inFlight = run?.status === "queued" || run?.status === "running";
  // A re-run replaces that month's slips, so it asks first; a first
  // calculation does not.
  const [confirming, setConfirming] = useState(false);
  const rerun = inFlight || run?.status === "failed";
  // D5: the divisor moved after this run, so its slips would freeze a
  // divisor the month is no longer on. A null lastRunDivisor counts as
  // different — the backend's lock rule does the same.
  const divisorChanged =
    !viewingOther &&
    run?.status === "completed" &&
    !status.locked &&
    status.lastRunDivisor !== status.divisorConvention;
  return (
    <div className={styles.card}>
      <div className={styles.monthHead}>
        <h2 className={styles.panelTitle}>{fmtMonthHead(month)}</h2>
      </div>
      <dl className={styles.policyFacts}>
        <div>
          <dt>Daily Salary Calculation</dt>
          <dd>
            {DIVISOR_WORDS[status.divisorConvention]?.short ?? status.divisorConvention}{" "}
            <Link to="/admin/company/payroll?tab=structures" className={styles.monthLink}>
              Change
            </Link>
          </dd>
        </div>
        <div>
          <dt>Is This Month Locked?</dt>
          <dd>{status.locked ? "Yes" : "No"}</dd>
        </div>
      </dl>
      {viewingOther ? null : status.locked ? (
        <p className={styles.lockedLine} role="status">
          This month has been completed and locked.
          <br />
          Salary slips for this month are final and cannot be changed.
        </p>
      ) : (
        <>
          {inFlight ? <InFlightLine run={run} /> : null}
          {status.canRun ? (
            <>
              {inFlight ? null : <OverrideControl month={month} members={members} />}
              <Form method="post" className={styles.saveForm}>
                <input type="hidden" name="intent" value="run-trigger" />
                <input type="hidden" name="month" value={month} />
                {result?.state === "error" ? (
                  <p className={styles.errorLine} role="alert">
                    {result.message}
                  </p>
                ) : null}
                {rerun && confirming ? (
                  <p className={styles.hint} role="status">
                    Calculating again replaces this month&rsquo;s salary slips with a fresh
                    calculation.
                  </p>
                ) : null}
                <div className={styles.saveRow}>
                  {rerun && !confirming ? (
                    <button
                      type="button"
                      className={styles.saveButton}
                      disabled={busy}
                      onClick={() => setConfirming(true)}
                    >
                      Calculate Again
                    </button>
                  ) : (
                    <button
                      type="submit"
                      className={styles.saveButton}
                      disabled={busy}
                      aria-busy={busy ? true : undefined}
                    >
                      {busy ? <Spinner size={13} /> : null}
                      {busy ? "Starting…" : rerun ? "Yes, calculate again" : "Calculate Salary"}
                    </button>
                  )}
                  {rerun && confirming ? (
                    <button
                      type="button"
                      className={styles.quietButton}
                      disabled={busy}
                      onClick={() => setConfirming(false)}
                    >
                      Keep this month&rsquo;s slips
                    </button>
                  ) : null}
                </div>
              </Form>
            </>
          ) : inFlight ? null : (
            // Never a dead button: the backend's own reason stands in when
            // the month cannot run (SR10) and no run is already going.
            <p className={styles.hint} role="status">
              {status.runBlockedReason}
            </p>
          )}
        </>
      )}
      {divisorChanged ? (
        <p className={styles.noticeLine} role="status">
          Divisor changed since this month was run — run again before locking.
        </p>
      ) : null}
      {viewingOther ? (
        <p className={styles.hint}>
          <Link to="/admin/company/payroll?tab=runs" className={styles.monthLink}>
            Back to {fmtMonthHead(salaryMonth)}
          </Link>
        </p>
      ) : null}
    </div>
  );
}

/** A queued/running run: the BE runs asynchronously, so the card says so
 *  and offers the revalidate — no polling loop. The run form below stays
 *  reachable: re-posting the month is the BE's own reclaim for a dead run
 *  (and is idempotent while one is genuinely still going). */
function InFlightLine({ run }: { run: PayrollRunView }) {
  const revalidator = useRevalidator();
  return (
    <div className={styles.inFlight}>
      <span className={styles.statusPill} data-status={run.status}>
        <span className={styles.statusDot} aria-hidden="true" />
        {run.status === "queued" ? "Waiting to Start" : "In Progress"}
      </span>
      <span className={styles.hint}>
        Salary calculation is running in the background.
        <br />
        Press Refresh to check the latest status.
      </span>
      <button
        type="button"
        className={styles.probeButton}
        onClick={() => {
          if (revalidator.state === "idle") void revalidator.revalidate();
        }}
        disabled={revalidator.state !== "idle"}
      >
        Refresh
      </button>
    </div>
  );
}

function RunCard({ run }: { run: PayrollRunView }) {
  const finished = run.finishedAt !== null;
  return (
    <div className={styles.card}>
      <div className={styles.monthHead}>
        <h2 className={styles.panelTitle}>Salary Calculation</h2>
        <span className={styles.statusPill} data-status={run.status}>
          <span className={styles.statusDot} aria-hidden="true" />
          {run.status === "completed"
            ? "Completed"
            : run.status === "failed"
              ? "Failed"
              : run.status === "queued"
                ? "Waiting to Start"
                : "In Progress"}
        </span>
      </div>
      <dl className={styles.policyFacts}>
        <div>
          <dt>Started At</dt>
          <dd>{fmtWhen(run.startedAt)}</dd>
        </div>
        <div>
          <dt>Finished At</dt>
          <dd>{finished ? fmtWhen(run.finishedAt) : "—"}</dd>
        </div>
      </dl>
    </div>
  );
}

/** The summary exactly as the BE built it — every number on the page comes
 *  from here, nothing is recomputed. */
function SummaryCard({ run }: { run: PayrollRunView }) {
  const summary = run.summary;
  if (summary === null) return null;
  if (summary.status === "no_employees") {
    return (
      <div className={styles.card}>
        <h2 className={styles.panelTitle}>Salary Calculation Summary</h2>
        <p className={styles.empty} role="status">
          No employees were included in this month's salary calculation.
          <br />
          To include an employee, make sure their joining date and salary structure have been added.
        </p>
      </div>
    );
  }
  return (
    <div className={styles.card}>
      <h2 className={styles.panelTitle}>Salary Calculation Summary</h2>
      <dl className={styles.policyFacts}>
        <div>
          <dt>Total Employees</dt>
          <dd>{summary.employees}</dd>
        </div>
        <div>
          <dt>Salary Slips Created</dt>
          <dd>{summary.payslips}</dd>
        </div>
        <div>
          <dt>Pending Amounts to Recover</dt>
          <dd>
            {fmtMoney(summary.recovery.outstandingBefore)} →{" "}
            {fmtMoney(summary.recovery.outstandingAfter)}
          </dd>
        </div>
        <div>
          <dt>New Amounts to Recover This Month</dt>
          <dd>{fmtMoney(summary.recovery.raisedThisRun)}</dd>
        </div>
        <div>
          <dt>Extra Salary Payments</dt>
          <dd>
            {summary.offCycle.applied} included in salary slips
            {summary.offCycle.staged > 0
              ? `, ${summary.offCycle.staged} waiting for the next salary calculation`
              : ""}
          </dd>
        </div>
      </dl>
      {summary.skips.length > 0 ? (
        <div className={styles.listBlock}>
          <h3 className={styles.listTitle}>Employees Not Included</h3>
          <ul className={styles.lineItems}>
            {summary.skips.map((skip) => (
              <li key={`${skip.employee}-${skip.reason}`} className={styles.lineItem}>
                <span className={styles.skipPill}>{SKIP_LABELS[skip.reason] ?? skip.reason}</span>
                <strong className={styles.itemName}>{skip.employee}</strong>
                <span className={styles.itemDetail}>{skip.detail}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {summary.warnings.length > 0 ? (
        <div className={styles.listBlock}>
          <h3 className={styles.listTitle}>Important Messages</h3>
          <ul className={styles.lineItems}>
            {summary.warnings.map((warning) => (
              <li key={warning} className={styles.lineItem}>
                <span className={styles.itemDetail}>{warning}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {summary.offCycle.orphaned.length > 0 ? (
        <div className={styles.listBlock}>
          <h3 className={styles.listTitle}>Extra Payments Not Included</h3>
          <ul className={styles.lineItems}>
            {summary.offCycle.orphaned.map((orphan) => (
              <li key={`${orphan.employee}-${orphan.label}`} className={styles.lineItem}>
                <strong className={styles.itemName}>{orphan.employee}</strong>
                <span className={styles.itemDetail}>
                  "{orphan.label}" – {fmtMoney(String(orphan.amount))}.
                  <br />
                  This employee's salary calculation was skipped.
                  <br />
                  Please move this extra payment to another month.
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

function HistoryCard({
  history,
  chosenMonth,
  salaryMonth,
}: {
  history: PayrollRunView[];
  chosenMonth: string;
  salaryMonth: string;
}) {
  if (history.length === 0) {
    return (
      <div className={styles.card}>
        <h2 className={styles.panelTitle}>Salary History</h2>
        <p className={styles.panelLede}>See the salary calculations that have been done earlier.</p>
        <p className={styles.empty}>
          No salary calculations have been done yet.
          <br />
          Once you calculate salary for a month, the details will appear here.
        </p>
      </div>
    );
  }
  return (
    <div className={styles.card}>
      <h2 className={styles.panelTitle}>Salary History</h2>
      <p className={styles.panelLede}>See the salary calculations that have been done earlier.</p>
      <table className={styles.historyTable}>
        <thead>
          <tr>
            <th scope="col">Month</th>
            <th scope="col">Status</th>
            <th scope="col">Salary Slips</th>
            <th scope="col">Started On</th>
          </tr>
        </thead>
        <tbody>
          {history.map((run) => (
            <tr key={run.id}>
              <td>
                {run.month === chosenMonth ? (
                  <strong>{fmtMonthHead(run.month)}</strong>
                ) : run.month === salaryMonth ? (
                  // The salary month's own row opens the plain Runs page —
                  // `?month=` there would read as a past-month view (D15).
                  <Link to="/admin/company/payroll?tab=runs" className={styles.monthLink}>
                    {fmtMonthHead(run.month)}
                  </Link>
                ) : (
                  <Link
                    to={`/admin/company/payroll?tab=runs&month=${run.month}`}
                    className={styles.monthLink}
                  >
                    {fmtMonthHead(run.month)}
                  </Link>
                )}
              </td>
              <td>
                <span className={styles.statusPill} data-status={run.status}>
                  <span className={styles.statusDot} aria-hidden="true" />
                  {run.status === "completed"
                    ? "Completed"
                    : run.status === "failed"
                      ? "Failed"
                      : run.status === "queued"
                        ? "Waiting to Start"
                        : "In Progress"}
                </span>
              </td>
              <td>{run.summary?.payslips ?? "—"}</td>
              <td className={styles.quietCell}>{fmtWhen(run.startedAt)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className={styles.hint}>Showing the latest 50 salary calculations.</p>
    </div>
  );
}
