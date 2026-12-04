import { useFetcher } from "react-router";
import { useId, useRef } from "react";
import { fmtMonthHead } from "../../payrollFormat";
import { fmtWhen } from "../../format";
import type { adminPayrollAction } from "../../payrollAction";
import type { PayrollMonthStatusView } from "../../payrollViews";
import type { LockView, PayrollRunView } from "../../payrollRunApi";
import { Spinner } from "../../../../components/ui/Spinner";
import dialogStyles from "../JobSettingsDialog.module.css";
import styles from "./RunsLockCard.module.css";

/**
 * The month lock (28-4, 28-5 D3/D13): the Lock button follows the backend's
 * `canLock` (the BE answers true only for the owner, on a month that has
 * ended with a completed run on the current divisor); every other admin sees
 * who can lock instead, from the backend's owner name. The receipt renders
 * read-only on a locked month. Staged extra payments are no longer listed
 * here (28-15): the lock is refused while any is staged, and the notice
 * above the month card names them. The dialog's Cancel takes focus when it opens
 * (the safe action in a destructive confirmation — React's `autoFocus` does
 * nothing on a dialog mounted closed), and the title reads the month in words.
 */
export function RunsLockCard({
  month,
  status,
  run,
  lock,
  isOwner,
  viewingOther,
}: {
  month: string;
  status: PayrollMonthStatusView;
  run: PayrollRunView | null;
  lock: LockView | null;
  isOwner: boolean;
  viewingOther: boolean;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const fetcher = useFetcher<typeof adminPayrollAction>();
  const busy = fetcher.state !== "idle";
  const result =
    fetcher.data !== undefined && isRunResult(fetcher.data, "lock-month") ? fetcher.data : null;
  const completed = run?.status === "completed";
  const saved = result !== null && result.state === "done" && lock !== null;
  // A viewed past month is read-only: its Lock belongs to the salary-month
  // page, even when it has a completed, unlocked run (28-5 D2).
  const offerable = completed && !status.locked && !viewingOther;
  if (lock === null && !offerable) return null;
  // The owner reads the backend's own reason verbatim; a non-owner is told
  // who can lock, from the backend's owner name — never a name comparison. A
  // blank name (an older backend) is no name, so the reason stands instead.
  const ownerName = status.ownerName?.trim() ?? "";
  const lockReason =
    !isOwner && ownerName !== ""
      ? `Only ${ownerName} can lock this month`
      : status.lockBlockedReason;
  return (
    <div className={styles.card}>
      {lock !== null ? (
        <>
          <h2 className={styles.panelTitle}>Month Locked</h2>
          <p className={styles.lockedLine} role="status">
            {lock.confirmation.statement}
          </p>
          <p className={styles.hint}>{lock.confirmation.permanence}</p>
          <p className={styles.hint}>{lock.confirmation.remedy}</p>
          <p className={styles.itemDetail}>Locked At: {fmtWhen(lock.lockedAt)}</p>
        </>
      ) : (
        <>
          <h2 className={styles.panelTitle}>Lock This Month</h2>
          <p className={styles.panelLede}>
            Once you lock this month, all salary slips, deductions and attendance details become
            final.
            <br />
            You cannot unlock this month later.
          </p>
          {status.canLock ? (
            <div className={styles.saveRow}>
              <button
                type="button"
                className={styles.saveButton}
                disabled={busy}
                onClick={() => {
                  dialogRef.current?.showModal();
                  cancelRef.current?.focus();
                }}
                aria-haspopup="dialog"
              >
                {busy ? <Spinner size={13} /> : null}
                {busy ? "Locking…" : "Lock This Month"}
              </button>
            </div>
          ) : lockReason !== null ? (
            <p className={styles.hint} role="status">
              {lockReason}
            </p>
          ) : null}
        </>
      )}
      {(offerable && status.canLock) || saved ? (
        <dialog
          ref={dialogRef}
          className={dialogStyles.dialog}
          aria-labelledby={titleId}
          // Mid-send the dialog locks (CAP-5): backdrop click and Esc cannot
          // dismiss it while the lock posts — an accidental dismissal on a
          // permanent action is exactly the accident this lock exists for.
          onCancel={(event) => {
            if (busy) event.preventDefault();
          }}
          onKeyDown={(event) => {
            // Chrome only honours a cancelled `cancel` event once per user gesture, so a
            // second Esc mid-send would still close the dialog; stop the key itself.
            if (busy && event.key === "Escape") event.preventDefault();
          }}
          onClick={(event) => {
            if (event.target === dialogRef.current && !busy) dialogRef.current?.close();
          }}
        >
          {saved && lock !== null ? (
            <div className={dialogStyles.dialogForm}>
              <h3 id={titleId} className={dialogStyles.dialogTitle}>
                {fmtMonthHead(month)} Locked Successfully
              </h3>
              <p className={dialogStyles.savedMark} role="status">
                {lock.confirmation.statement}
              </p>
              <div className={dialogStyles.dialogActions}>
                <button
                  type="button"
                  className={dialogStyles.saveButton}
                  onClick={() => dialogRef.current?.close()}
                >
                  Close
                </button>
              </div>
            </div>
          ) : (
            <fetcher.Form method="post" className={dialogStyles.dialogForm}>
              <input type="hidden" name="intent" value="lock-month" />
              <input type="hidden" name="month" value={month} />
              <h3 id={titleId} className={dialogStyles.dialogTitle}>
                Lock {fmtMonthHead(month)}?
              </h3>
              <p className={dialogStyles.dialogHint}>
                After locking this month, you cannot change salary slips, deductions or attendance
                details.
              </p>
              <p className={dialogStyles.dialogHint}>
                This action cannot be undone. You cannot unlock this month later.
              </p>
              {result?.state === "error" ? (
                <p className={dialogStyles.dialogError} role="alert">
                  {result.message}
                </p>
              ) : null}
              <div className={dialogStyles.dialogActions}>
                <button
                  ref={cancelRef}
                  type="button"
                  className={dialogStyles.quietButton}
                  onClick={() => dialogRef.current?.close()}
                  disabled={busy}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className={styles.saveButton}
                  disabled={busy}
                  aria-busy={busy ? true : undefined}
                >
                  {busy ? <Spinner size={13} /> : null}
                  {busy ? "Locking…" : "Lock Permanently"}
                </button>
              </div>
            </fetcher.Form>
          )}
        </dialog>
      ) : null}
    </div>
  );
}

/** The action-result guard the run and lock cards share. */
export function isRunResult(
  data: unknown,
  kind: string,
): data is { kind: string; state: "done" } | { kind: string; state: "error"; message: string } {
  if (typeof data !== "object" || data === null) return false;
  return (data as { kind?: unknown }).kind === kind;
}
