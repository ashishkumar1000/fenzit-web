import { useFetcher } from "react-router";
import { useId, useRef } from "react";
import { fmtMonthHead } from "../../payrollFormat";
import { fmtWhen } from "../../format";
import type { adminPayrollAction } from "../../payrollAction";
import type { PayrollMonthStatusView } from "../../payrollViews";
import type { PayrollRunView } from "../../payrollRunApi";
import { Spinner } from "../../../../components/ui/Spinner";
import dialogStyles from "../JobSettingsDialog.module.css";
import { isRunResult } from "./RunsLockCard";
import styles from "./RunsApprovalCard.module.css";

/**
 * The owner's approval of the month's latest run (28-19). It sits between the
 * run and the permanent lock: the lock needs it. Every state comes from the
 * backend's `approval` — the page never decides who may approve and never
 * infers "approved" from the run list. A non-owner admin sees who it waits
 * for and gets no button; a locked or past month shows nothing here (the lock
 * receipt and the history say it). Esc and backdrop are blocked while sending.
 */
export function RunsApprovalCard({
  month,
  status,
  run,
  isOwner,
  viewingOther,
}: {
  month: string;
  status: PayrollMonthStatusView;
  run: PayrollRunView | null;
  isOwner: boolean;
  viewingOther: boolean;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const fetcher = useFetcher<typeof adminPayrollAction>();
  const busy = fetcher.state !== "idle";
  const result =
    fetcher.data !== undefined && isRunResult(fetcher.data, "approve-run") ? fetcher.data : null;
  const approval = status.approval;
  if (
    approval === undefined ||
    approval.state === "none" ||
    run === null ||
    run.status !== "completed" ||
    status.locked ||
    viewingOther
  )
    return null;

  if (approval.state === "approved") {
    return (
      <div className={styles.card}>
        <h2 className={styles.panelTitle}>Owner Approval</h2>
        <p className={styles.lockedLine} role="status">
          Approved by {approval.approvedByName ?? "the company owner"}
          {approval.approvedAt !== null ? ` on ${fmtWhen(approval.approvedAt)}` : ""}.
        </p>
      </div>
    );
  }

  const ownerName = status.ownerName?.trim() ?? "";
  const employees = run.summary?.employees ?? null;
  return (
    <div className={styles.card}>
      <h2 className={styles.panelTitle}>Owner Approval</h2>
      {approval.canApprove ? (
        <>
          <p className={styles.panelLede}>
            Check this month's salary calculation, then approve it. You can lock the month only
            after approving.
          </p>
          <div className={styles.saveRow}>
            <button
              type="button"
              className={styles.saveButton}
              disabled={busy}
              aria-haspopup="dialog"
              onClick={() => {
                dialogRef.current?.showModal();
                cancelRef.current?.focus();
              }}
            >
              {busy ? <Spinner size={13} /> : null}
              {busy ? "Approving…" : "Approve This Run"}
            </button>
          </div>
        </>
      ) : isOwner ? (
        // The owner cannot approve yet (an extra payment is waiting, a run is
        // in progress…): the backend's own reason, verbatim.
        <p className={styles.hint} role="status">
          {status.lockBlockedReason ?? "This run cannot be approved right now."}
        </p>
      ) : (
        <p className={styles.hint} role="status">
          Waiting for {ownerName !== "" ? ownerName : "the company owner"} to approve this month's
          salary calculation.
        </p>
      )}
      {approval.canApprove ? (
        <dialog
          ref={dialogRef}
          className={dialogStyles.dialog}
          aria-labelledby={titleId}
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
          <fetcher.Form method="post" className={dialogStyles.dialogForm}>
            <input type="hidden" name="intent" value="approve-run" />
            <input type="hidden" name="runId" value={run.id} />
            <h3 id={titleId} className={dialogStyles.dialogTitle}>
              Approve {fmtMonthHead(month)}?
            </h3>
            <p className={dialogStyles.dialogHint}>
              You are approving this month's salary calculation
              {employees !== null
                ? ` for ${employees} ${employees === 1 ? "employee" : "employees"}`
                : ""}
              .
            </p>
            <p className={dialogStyles.dialogHint}>
              Approving is not the permanent lock. If anything changes, run the month again and
              approve the new calculation.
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
                {busy ? "Approving…" : "Approve"}
              </button>
            </div>
          </fetcher.Form>
        </dialog>
      ) : null}
    </div>
  );
}
