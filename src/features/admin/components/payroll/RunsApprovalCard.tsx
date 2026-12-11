import { ShieldCheck } from "lucide-react";
import { useFetcher } from "react-router";
import { useId, useRef } from "react";
import { fmtMonthHead, fmtNetPayLine } from "../../payrollFormat";
import { fmtWhen } from "../../format";
import type { adminPayrollAction } from "../../payrollAction";
import type { PayrollMonthStatusView } from "../../payrollViews";
import type { PayrollRunView } from "../../payrollRunApi";
import { Spinner } from "../../../../components/ui/Spinner";
import dialogStyles from "../JobSettingsDialog.module.css";
import { isRunResult } from "./runResult";
import styles from "./RunsApprovalCard.module.css";

/**
 * The owner's approval of the month's latest run (28-19), as the one bar
 * inside the merged month card: the approved state reads as a receipt, the
 * pending one carries the one button. Every state comes from the backend's
 * `approval` — the page never decides who may approve and never infers
 * "approved" from the run list. A non-owner admin sees who it waits for and
 * gets no button; a locked or past month shows nothing here (the lock receipt
 * and history say it). The owner sees the approved receipt as well (owner
 * decision, 2026-12-10): the month is already the context, so it is one quiet
 * sentence naming who approved and when, with no button and no offer to
 * approve again — the lock is the next step, not a repeat of this one. Esc
 * and backdrop are blocked while sending.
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
  const ownerName = status.ownerName?.trim() ?? "";
  const employees = run.summary?.employees ?? null;
  const netPayLine = fmtNetPayLine(month, run.summary);
  const approved = approval.state === "approved";
  return (
    <section className={styles.bar} aria-label="Owner approval">
      <span className={styles.icon} aria-hidden="true">
        <ShieldCheck size={16} />
      </span>
      <p className={styles.text}>
        <strong className={styles.label}>Owner approval:</strong>{" "}
        {approved ? (
          <span role="status">
            Approved by {approval.approvedByName ?? "the company owner"}
            {approval.approvedAt !== null ? ` on ${fmtWhen(approval.approvedAt)}` : ""}.
          </span>
        ) : approval.canApprove ? (
          "Check this month's salary calculation, then approve it. Locking the month needs an approval first."
        ) : (
          `Waiting for ${ownerName !== "" ? ownerName : "the company owner"} to approve this month's salary calculation.`
        )}
      </p>
      {approved ? null : approval.canApprove ? (
        <button
          type="button"
          className={styles.approveButton}
          disabled={busy}
          aria-haspopup="dialog"
          onClick={() => {
            dialogRef.current?.showModal();
            cancelRef.current?.focus();
          }}
        >
          {busy ? <Spinner size={13} /> : null}
          {busy ? "Approving…" : `Approve salary for ${fmtMonthHead(month)}`}
        </button>
      ) : isOwner && status.lockBlockedReason !== null ? (
        // The owner cannot approve yet (an extra payment is waiting, a run
        // is in progress…): the backend's own reason, verbatim.
        <span className={styles.reason} role="status">
          {status.lockBlockedReason}
        </span>
      ) : null}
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
            <p className={dialogStyles.dialogConsequence}>
              You are approving this month's salary calculation
              {employees !== null
                ? ` for ${employees} ${employees === 1 ? "employee" : "employees"}`
                : ""}
              .
            </p>
            {netPayLine !== null ? (
              <p className={dialogStyles.dialogConsequence}>{netPayLine}</p>
            ) : null}
            <p className={dialogStyles.dialogHint}>
              Approving is not the permanent lock. If anything changes, calculate the month again
              and approve the new calculation.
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
                className={dialogStyles.saveButton}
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
    </section>
  );
}
