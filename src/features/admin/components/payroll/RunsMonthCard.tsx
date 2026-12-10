import { Lock } from "lucide-react";
import { Link, Form, useActionData, useNavigation, useRevalidator } from "react-router";
import { useState } from "react";
import { fmtWhen } from "../../format";
import type { adminPayrollAction } from "../../payrollAction";
import { DIVISOR_WORDS, fmtMonthHead } from "../../payrollFormat";
import type { PayrollMonthStatusView } from "../../payrollViews";
import type { PayrollRunView } from "../../payrollRunApi";
import type { MemberRow } from "../../companyApi";
import { Spinner } from "../../../../components/ui/Spinner";
import { OverrideControl } from "./OverrideDialog";
import { isRunResult } from "./RunsLockCard";
import styles from "./RunsMonthCard.module.css";

/**
 * The Runs tab's month blocks, moved out of RunsPanel (ledger 1809): the
 * loose ends before a run, the month card with its run button, the in-flight
 * line and the run card.
 */

/** "2 pending leave requests" / "1 pending leave request" / "No pending leave
 *  requests"; the missing check-outs read the same way. */
export function LooseEnds({ status }: { status: PayrollMonthStatusView }) {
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

export function MonthCard({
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
  // A re-run replaces that month's slips, so it asks first — whether the
  // previous attempt failed or already completed. A first calculation does
  // not ask.
  const [confirming, setConfirming] = useState(false);
  const rerun = inFlight || run?.status === "failed" || run?.status === "completed";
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
          <dt>Month status</dt>
          <dd>
            <span className={styles.stateChip} data-locked={status.locked}>
              {status.locked ? <Lock size={12} aria-hidden="true" /> : null}
              {status.locked ? "Locked" : "Open"}
            </span>
          </dd>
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

export function RunCard({ run }: { run: PayrollRunView }) {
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
