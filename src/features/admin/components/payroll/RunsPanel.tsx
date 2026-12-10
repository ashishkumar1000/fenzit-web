import { useRevalidator } from "react-router";
// eslint-disable-next-line no-restricted-imports -- effects wire the module run watcher and toast announcements, never server reads
import { useEffect, useRef } from "react";
import type { PayrollMonthStatusView } from "../../payrollViews";
import type { LockView, PayrollRunView } from "../../payrollRunApi";
import { resumePayrollRunWatch, setPayrollRunRevalidator } from "../../payrollRunWatcher";
import type { MemberRow } from "../../companyApi";
import { LooseEnds, MonthCard } from "./RunsMonthCard";
import { RunsFindings } from "./RunsSummaryCard";
import { RunsEsiExportCard } from "./RunsEsiExportCard";
import { RunsHistoryCard } from "./RunsHistoryCard";
import type { RunOverrideRowView } from "../../payrollRunApi";
import { StagedExtrasNotice } from "./StagedExtrasNotice";
import styles from "./RunsPanel.module.css";
import { LoadFailed } from "../LoadFailed";
import { RunFailedArt } from "../RunFailedArt";

/**
 * The Runs tab: everything about the salary month — the reminder and loose
 * ends before the run, the month's facts and its run button, the run's status
 * and summary, the lock, and the company's run history. Extra payments live
 * on their own tab; this tab only says when staged ones are waiting. The month is the
 * backend's salary month; a past month opens from History read-only. The
 * status machine is async on the BE; a manual Refresh revalidates the loader
 * (no polling loop anywhere).
 */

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
  members,
  overrides,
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
  members: SliceOf<MemberRow[]>;
  /** The month's statutory overrides, for the dialog's review list. */
  overrides: SliceOf<RunOverrideRowView[]>;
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
  if (!monthStatus.ok || !lock.ok || !members.ok) {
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
  const locked = lock.data !== null || status.locked;
  return (
    <div className={styles.stack}>
      <div className={styles.monthBlock}>
        {viewingOther ? null : (
          <StagedExtrasNotice
            month={salaryMonth}
            status={status}
            hasCompletedRun={
              run?.status === "completed" ||
              history.some((r) => r.month === salaryMonth && r.status === "completed")
            }
          />
        )}
        {showLooseEnds ? <LooseEnds status={status} /> : null}
        <MonthCard
          month={month}
          salaryMonth={salaryMonth}
          viewingOther={viewingOther}
          isOwner={isOwner}
          status={status}
          run={run}
          lock={lock.data}
          members={members.data}
          overrides={overrides}
        />
        <RunsEsiExportCard
          key={month}
          month={month}
          run={run}
          runStale={runStale}
          viewingOther={viewingOther}
        />
        {run !== null && runStale ? (
          <div className={styles.card}>
            <p className={styles.hint} role="status">
              The salary calculation has been running for more than 15 minutes.
              <br />
              It may have stopped working.
              <br />
              Calculate salary again to start a fresh calculation for the month.
            </p>
          </div>
        ) : null}
        {run !== null && run.status === "completed" ? (
          <RunsFindings
            run={run}
            members={members.data}
            locked={locked}
            readOnly={viewingOther}
            isOwner={isOwner}
          />
        ) : null}
        {run !== null && run.status === "failed" && run.errorMessage !== null ? (
          <div className={styles.card}>
            <div className={styles.failedLayout}>
              <div className={styles.failedBody}>
                <h2 className={styles.panelTitle}>Salary calculation failed</h2>
                <p className={styles.failedCopy} role="alert">
                  We could not finish this salary calculation. Calculate salary again to retry. If
                  it keeps failing, send us the month and the time it failed.
                </p>
              </div>
              <div className={styles.failedArt}>
                <RunFailedArt />
              </div>
            </div>
          </div>
        ) : null}
      </div>
      <RunsHistoryCard history={history} chosenMonth={month} salaryMonth={salaryMonth} />
    </div>
  );
}
