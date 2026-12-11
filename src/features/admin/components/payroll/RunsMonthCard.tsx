import { CalendarDays, Clock, Info, Lock, Percent, RefreshCw } from "lucide-react";
import { Link, Form, useActionData, useNavigation, useRevalidator } from "react-router";
import { useCallback, useId, useRef, useState } from "react";
import { fmtWhen } from "../../format";
import type { adminPayrollAction } from "../../payrollAction";
import { DIVISOR_WORDS, fmtMonthHead } from "../../payrollFormat";
import type { PayrollMonthStatusView } from "../../payrollViews";
import type { RunOverrideRowView } from "../../payrollRunApi";
import type { MemberRow } from "../../companyApi";
import type { LockView, PayrollRunView } from "../../payrollRunApi";
import { Spinner } from "../../../../components/ui/Spinner";
import dialogStyles from "../JobSettingsDialog.module.css";
import { RunsApprovalCard } from "./RunsApprovalCard";
import { RunsExportButton } from "./RunsExportButton";
import { OverrideDialog } from "./OverrideDialog";
import { RunsReminder } from "./RunsReminder";
import { RerunArt } from "./RerunArt";
import { RunsLockButton } from "./RunsLockButton";
import { isRunResult } from "./runResult";
import { RunsMetrics } from "./RunsSummaryCard";
import styles from "./RunsMonthCard.module.css";

/**
 * The Runs tab's month blocks: the loose ends before a run, and the merged
 * month card — the month and its state, the facts, the actions, the five
 * headline numbers and the owner's approval, all in one card. The employees
 * the run left out and its messages follow below it.
 */

/** "2 pending leave requests" / "1 pending leave request" / "No pending leave
 *  requests"; the missing check-outs read the same way. */
export function LooseEnds({ status }: { status: PayrollMonthStatusView }) {
  const leaves = status.pendingLeaveRequests;
  const checkouts = status.missingCheckouts;
  return (
    <div className={styles.card}>
      <h2 className={styles.panelTitle}>Before you calculate</h2>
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
  isOwner,
  status,
  run,
  lock,
  members,
  overrides,
}: {
  month: string;
  salaryMonth: string;
  viewingOther: boolean;
  isOwner: boolean;
  status: PayrollMonthStatusView;
  run: PayrollRunView | null;
  /** The month's lock receipt, read only for the locked chip's explanation. */
  lock: LockView | null;
  /** The roster the "Deductions" dialog picks an employee from. */
  members: MemberRow[];
  /** The month's statutory overrides, for the dialog's review list. */
  overrides: { ok: true; data: RunOverrideRowView[] } | { ok: false };
}) {
  const action = useActionData<typeof adminPayrollAction>();
  const lockInfoRef = useRef<HTMLDialogElement>(null);
  const lockInfoTitleId = useId();
  const lockInfoTipId = useId();
  const rerunTitleId = useId();
  // A conditionally-mounted <dialog> opens on mount: the native `open`
  // attribute would show it as a non-modal box, so showModal() is the point.
  const openRerunDialog = useCallback((el: HTMLDialogElement | null) => {
    if (el !== null && !el.open) el.showModal();
  }, []);
  const busy = useNavigation().state !== "idle";
  const result = action !== undefined && isRunResult(action, "run-trigger") ? action : null;
  const inFlight = run?.status === "queued" || run?.status === "running";
  // A re-run replaces that month's slips, so it asks first — whether the
  // previous attempt failed or already completed. A first calculation does
  // not ask.
  const rerun = inFlight || run?.status === "failed" || run?.status === "completed";
  // The question is asked against one exact run state: once the run it was
  // asked about moves on (queued, running, finished), the bar closes itself.
  const runKey = run === null ? "none" : `${run.id}:${run.status}:${run.startedAt}`;
  const [confirmingFor, setConfirmingFor] = useState<string | null>(null);
  const [deductionsOpen, setDeductionsOpen] = useState(false);
  const confirming = confirmingFor === runKey && rerun;
  const divisorWords = DIVISOR_WORDS[status.divisorConvention]?.short ?? status.divisorConvention;
  // D5: the divisor moved after this run, so its slips would freeze a
  // divisor the month is no longer on. A null lastRunDivisor counts as
  // different — the backend's lock rule does the same.
  const divisorChanged =
    !viewingOther &&
    run?.status === "completed" &&
    !status.locked &&
    status.lastRunDivisor !== status.divisorConvention;
  // The salary workbook needs slips to hold: a month whose calculation found
  // nobody to pay has a completed run but nothing to download.
  const canExport =
    run?.status === "completed" &&
    run.summary?.status !== "no_employees" &&
    (run.summary === null || run.summary.payslips > 0);
  // One filled button at a time, and it follows the month's next step:
  // lock once it is lockable, otherwise approve while an approval is waiting
  // (the approval bar inside this card carries that button). Re-running is the
  // primary only when neither of those is the next thing to do.
  const lockProminent =
    status.canLock && run?.status === "completed" && !status.locked && !viewingOther;
  const approvalProminent =
    !lockProminent &&
    !viewingOther &&
    !status.locked &&
    run?.status === "completed" &&
    status.approval !== undefined &&
    status.approval.state === "pending" &&
    status.approval.canApprove;
  return (
    <div className={styles.card}>
      <div className={styles.head}>
        <div className={styles.headText}>
          <div className={styles.titleRow}>
            <h2 className={styles.panelTitle}>{fmtMonthHead(month)}</h2>
            {status.locked ? (
              <>
                <button
                  type="button"
                  className={styles.lockedChip}
                  aria-haspopup={lock !== null ? "dialog" : undefined}
                  disabled={lock === null}
                  onClick={() => lockInfoRef.current?.showModal()}
                >
                  <Lock size={12} aria-hidden="true" />
                  Locked
                  {lock !== null ? (
                    <span className={styles.lockedChipTime}>on {fmtWhen(lock.lockedAt)}</span>
                  ) : null}
                </button>
                {lock !== null ? (
                  <>
                    <span className={styles.infoWrap}>
                      <button
                        type="button"
                        className={styles.infoButton}
                        aria-label="What the lock means"
                        aria-haspopup="dialog"
                        aria-describedby={lockInfoTipId}
                        onClick={() => lockInfoRef.current?.showModal()}
                      >
                        <Info size={16} aria-hidden="true" />
                      </button>
                      <span id={lockInfoTipId} role="tooltip" className={styles.tooltip}>
                        <span className={styles.tooltipHead}>
                          <Lock size={12} aria-hidden="true" />
                          {fmtMonthHead(month)} locked
                        </span>
                        <span className={styles.tooltipStatement}>
                          {lock.confirmation.statement}
                        </span>
                        <span className={styles.tooltipMuted}>{lock.confirmation.permanence}</span>
                        <span className={styles.tooltipRemedy}>{lock.confirmation.remedy}</span>
                      </span>
                    </span>
                  </>
                ) : null}
              </>
            ) : run !== null ? (
              <span className={styles.statusPill} data-status={run.status}>
                {inFlight ? (
                  <Spinner size={11} />
                ) : (
                  <span className={styles.statusDot} aria-hidden="true" />
                )}
                {run.status === "completed"
                  ? "Completed"
                  : run.status === "failed"
                    ? "Failed"
                    : run.status === "queued"
                      ? "Waiting to start"
                      : "In progress"}
              </span>
            ) : null}
          </div>
          {viewingOther ? (
            <p className={styles.metaLine}>
              This past month is read-only.{" "}
              <Link to="/admin/company/payroll?tab=runs" className={styles.monthLink}>
                Back to {fmtMonthHead(salaryMonth)}
              </Link>
            </p>
          ) : (
            <p className={styles.metaLine}>
              <CalendarDays size={16} aria-hidden="true" />
              <span>
                Daily salary calculation:{" "}
                <strong className={styles.metaStrong}>{divisorWords}</strong>
                <span aria-hidden="true"> · </span>
                <Link to="/admin/company/payroll?tab=structures" className={styles.monthLink}>
                  Change
                </Link>
              </span>
            </p>
          )}
          {run !== null ? (
            <p className={styles.metaLine}>
              <Clock size={16} aria-hidden="true" />
              <span>
                Started at {fmtWhen(run.startedAt)}
                <span aria-hidden="true"> · </span>
                Finished at {run.finishedAt !== null ? fmtWhen(run.finishedAt) : "—"}
              </span>
            </p>
          ) : null}
          {/* Why there is no Calculate button: a fact about the month, said
              once under the facts, instead of a sentence squeezed beside the
              action row. */}
          {!viewingOther &&
          !status.locked &&
          !status.canRun &&
          !inFlight &&
          status.runBlockedReason !== null ? (
            <p className={styles.metaNote} role="status">
              <Info size={16} aria-hidden="true" />
              <span>{status.runBlockedReason}</span>
            </p>
          ) : null}
        </div>
        {viewingOther || status.locked ? (
          canExport ? (
            <div className={styles.actions}>
              {/* Keyed by month so a failure line from the month just left
                  never hangs under this one's download. */}
              <RunsExportButton key={month} month={month} />
            </div>
          ) : null
        ) : (
          <div className={styles.actions}>
            {canExport ? <RunsExportButton key={month} month={month} /> : null}
            {inFlight ? <InFlightLine /> : null}
            <button
              type="button"
              className={styles.deductionsButton}
              aria-haspopup="dialog"
              onClick={() => setDeductionsOpen(true)}
            >
              <Percent size={14} aria-hidden="true" />
              Deductions
            </button>
            <RunsLockButton
              month={month}
              status={status}
              run={run}
              isOwner={isOwner}
              viewingOther={viewingOther}
              prominent={lockProminent}
            />
            {status.canRun ? (
              rerun && confirming ? null : (
                <Form method="post" className={styles.runForm}>
                  <input type="hidden" name="intent" value="run-trigger" />
                  <input type="hidden" name="month" value={month} />
                  {result?.state === "error" ? (
                    <p className={styles.errorLine} role="alert">
                      {result.message}
                    </p>
                  ) : null}
                  <div className={styles.saveRow}>
                    {rerun ? (
                      <button
                        type="button"
                        className={
                          lockProminent || approvalProminent
                            ? styles.secondaryButton
                            : styles.primaryButton
                        }
                        disabled={busy}
                        onClick={() => setConfirmingFor(runKey)}
                      >
                        <RefreshCw size={14} aria-hidden="true" />
                        Calculate again
                      </button>
                    ) : (
                      <button
                        type="submit"
                        className={styles.primaryButton}
                        disabled={busy}
                        aria-busy={busy ? true : undefined}
                      >
                        {busy ? <Spinner size={13} /> : null}
                        {busy ? "Starting…" : "Calculate salary"}
                      </button>
                    )}
                  </div>
                </Form>
              )
            ) : null}
          </div>
        )}
      </div>
      {viewingOther || status.locked ? null : (
        <OverrideDialog
          month={month}
          members={members}
          overrides={overrides}
          open={deductionsOpen}
          onClose={() => setDeductionsOpen(false)}
        />
      )}
      {inFlight ? (
        <div className={styles.progressTrack} role="progressbar" aria-label="Calculating salary">
          <span className={styles.progressBar} />
        </div>
      ) : null}
      {rerun && confirming && !inFlight && status.canRun && !viewingOther && !status.locked ? (
        <dialog
          ref={openRerunDialog}
          className={dialogStyles.dialog}
          aria-labelledby={rerunTitleId}
          onCancel={(event) => {
            event.preventDefault();
            if (!busy) setConfirmingFor(null);
          }}
          onClick={(event) => {
            // A click on the dialog element itself is a click on the backdrop.
            if (event.target === event.currentTarget && !busy) setConfirmingFor(null);
          }}
        >
          <div className={dialogStyles.dialogForm}>
            <div className={styles.dialogArt}>
              <RerunArt />
            </div>
            <h3 id={rerunTitleId} className={dialogStyles.dialogTitle}>
              Calculate {fmtMonthHead(month)} again?
            </h3>
            <p className={dialogStyles.dialogHint}>
              This replaces this month&rsquo;s payslips with a fresh calculation. Attendance,
              deductions and extra payments are read again, and the new payslips take the old
              ones&rsquo; place.
            </p>
            <Form method="post" className={styles.runForm}>
              <input type="hidden" name="intent" value="run-trigger" />
              <input type="hidden" name="month" value={month} />
              {result?.state === "error" ? (
                <p className={styles.errorLine} role="alert">
                  {result.message}
                </p>
              ) : null}
              <div className={dialogStyles.dialogActions}>
                <button
                  type="button"
                  className={dialogStyles.quietButton}
                  disabled={busy}
                  onClick={() => setConfirmingFor(null)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className={dialogStyles.saveButton}
                  disabled={busy}
                  aria-busy={busy ? true : undefined}
                >
                  {busy ? <Spinner size={13} /> : null}
                  {busy ? "Starting…" : "Yes, calculate again"}
                </button>
              </div>
            </Form>
          </div>
        </dialog>
      ) : null}
      {divisorChanged ? (
        <p className={styles.noticeLine} role="status">
          The daily salary basis changed after this month was calculated. Calculate again before
          locking.
        </p>
      ) : null}
      {run?.status === "completed" && run.summary !== null ? (
        <>
          <hr className={styles.divider} />
          <RunsMetrics summary={run.summary} />
          <hr className={styles.divider} />
        </>
      ) : null}
      {run?.status === "completed" ? (
        <RunsApprovalCard
          month={month}
          status={status}
          run={run}
          isOwner={isOwner}
          viewingOther={viewingOther}
        />
      ) : null}
      <RunsReminder
        status={status}
        ownerName={status.ownerName}
        isOwner={isOwner}
        month={month}
        viewingOther={viewingOther}
      />
      {lock !== null ? (
        <dialog
          ref={lockInfoRef}
          className={dialogStyles.dialog}
          aria-labelledby={lockInfoTitleId}
          onClick={(event) => {
            if (event.target === lockInfoRef.current) lockInfoRef.current?.close();
          }}
        >
          <div className={dialogStyles.dialogForm}>
            <h3 id={lockInfoTitleId} className={dialogStyles.dialogTitle}>
              {fmtMonthHead(month)} is now final
            </h3>
            <p className={dialogStyles.dialogHint}>{lock.confirmation.statement}</p>
            <p className={dialogStyles.dialogHint}>{lock.confirmation.permanence}</p>
            <p className={dialogStyles.dialogHint}>{lock.confirmation.remedy}</p>
            <div className={dialogStyles.dialogActions}>
              <button
                type="button"
                className={dialogStyles.saveButton}
                onClick={() => lockInfoRef.current?.close()}
              >
                Close
              </button>
            </div>
          </div>
        </dialog>
      ) : null}
    </div>
  );
}

/** A queued/running run: the BE runs asynchronously, so the card says so
 *  and offers the revalidate — no polling loop. The run form stays
 *  reachable: re-posting the month is the BE's own reclaim for a dead run
 *  (and is idempotent while one is genuinely still going). */
function InFlightLine() {
  const revalidator = useRevalidator();
  return (
    <div className={styles.inFlight}>
      <Spinner size={14} />
      <span className={styles.hint}>Calculating salary in the background.</span>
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
