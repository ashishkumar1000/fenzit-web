import { Lock } from "lucide-react";
import { useFetcher } from "react-router";
import { useId, useRef } from "react";
import { fmtMonthHead, fmtNetPayLine } from "../../payrollFormat";
import type { adminPayrollAction } from "../../payrollAction";
import type { PayrollMonthStatusView } from "../../payrollViews";
import type { PayrollRunView } from "../../payrollRunApi";
import { Spinner } from "../../../../components/ui/Spinner";
import dialogStyles from "../JobSettingsDialog.module.css";
import { isRunResult } from "./runResult";
import styles from "./RunsLockButton.module.css";

/**
 * The month lock's one trigger (28-4, 28-5 D3/D13): it sits in the month
 * header beside the re-run action. The button follows the backend's
 * `canLock` (true only for the owner, on a month that has ended with a
 * completed run on the current divisor); every other admin sees who can lock
 * instead, from the backend's owner name. The lock cannot be undone, so the
 * dialog confirms it; its Cancel takes focus when it opens. The receipt lives
 * in the month card's locked chip.
 */
export function RunsLockButton({
  month,
  status,
  run,
  isOwner,
  viewingOther,
  prominent = false,
}: {
  month: string;
  status: PayrollMonthStatusView;
  run: PayrollRunView | null;
  isOwner: boolean;
  viewingOther: boolean;
  /** True when locking is the month's next step: the header's one filled
   *  action belongs to it, and the re-run beside it turns secondary. */
  prominent?: boolean;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const fetcher = useFetcher<typeof adminPayrollAction>();
  const busy = fetcher.state !== "idle";
  const result =
    fetcher.data !== undefined && isRunResult(fetcher.data, "lock-month") ? fetcher.data : null;
  const completed = run?.status === "completed";
  const saved = result !== null && result.state === "done";
  // A viewed past month is read-only: its Lock belongs to the salary-month
  // page, even when it has a completed, unlocked run (28-5 D2).
  const offerable = completed && !status.locked && !viewingOther;
  if (!offerable) return null;
  // The owner reads the backend's own reason verbatim; a non-owner is told
  // who can lock, from the backend's owner name — never a name comparison. A
  // blank name (an older backend) is no name, so the reason stands instead.
  const ownerName = status.ownerName?.trim() ?? "";
  const netPayLine = fmtNetPayLine(month, run?.summary);
  const lockReason =
    !isOwner && ownerName !== ""
      ? `Only ${ownerName} can lock this month`
      : status.lockBlockedReason;
  if (!status.canLock) {
    return lockReason !== null ? (
      <p className={styles.reason} role="status">
        {lockReason}
      </p>
    ) : null;
  }
  return (
    <>
      <button
        type="button"
        className={prominent ? `${styles.button} ${styles.buttonPrimary}` : styles.button}
        disabled={busy}
        onClick={() => {
          dialogRef.current?.showModal();
          cancelRef.current?.focus();
        }}
        aria-haspopup="dialog"
      >
        <Lock size={14} aria-hidden="true" />
        Lock
      </button>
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
        {saved ? (
          <div className={dialogStyles.dialogForm}>
            <h3 id={titleId} className={dialogStyles.dialogTitle}>
              {fmtMonthHead(month)} locked
            </h3>
            <p className={dialogStyles.savedMark} role="status">
              This month&rsquo;s salary is now final.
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
              After locking this month, you cannot change payslips, deductions or attendance.
            </p>
            <p className={dialogStyles.dialogConsequence}>
              This cannot be undone. You cannot unlock this month later.
            </p>
            {netPayLine !== null ? (
              <p className={dialogStyles.dialogConsequence}>{netPayLine}</p>
            ) : null}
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
                className={dialogStyles.saveButton}
                disabled={busy}
                aria-busy={busy ? true : undefined}
              >
                {busy ? <Spinner size={13} /> : null}
                {busy ? "Locking…" : "Lock permanently"}
              </button>
            </div>
          </fetcher.Form>
        )}
      </dialog>
    </>
  );
}
