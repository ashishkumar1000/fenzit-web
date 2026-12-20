import { useFetcher } from "react-router";
import { useId, useRef, useState, type ReactNode } from "react";
import { CircleStop, Pencil, Play, Trash2 } from "lucide-react";
import type { adminPayrollAction } from "../../payrollAction";
import { fmtDay } from "../../format";
import { esiEffectiveStart } from "../../esiForm";
import { fmtMoney } from "../../payrollFormat";
import type { DeductionHeadView } from "../../payrollViews";
import { Spinner } from "../../../../components/ui/Spinner";
import { DataTable, type TableCell } from "../Table";
import dialogStyles from "../JobSettingsDialog.module.css";
import styles from "./DeductionsPanel.module.css";
import { HeadForm } from "./HeadForm";
import { LoadFailed } from "../LoadFailed";
import { EmptyState } from "../EmptyState";

/**
 * The Deductions tab: company-level deduction heads — flat amounts or
 * percentages of Basic/Gross, effective-dated (the newest row at or before
 * a month applies). Each row carries its own actions: edit the figure, stop
 * the deduction (keep the history, resume it later), or delete the dated
 * revision for good.
 */

const HEADS_EMPTY_TITLE = "No deductions yet.";
const HEADS_EMPTY_GUIDANCE =
  "Add your first deduction and it will apply from the month you choose.";

/** The first salary month a stored date governs, matching the run engine. */
function appliedFrom(day: string): string {
  return esiEffectiveStart(day) ?? day;
}

type HeadsSlice = { ok: true; data: DeductionHeadView[] } | { ok: false };

export function DeductionsPanel({ heads }: { heads: HeadsSlice }) {
  if (!heads.ok) {
    return (
      <div className={styles.card}>
        <LoadFailed>We could not load the deduction details.</LoadFailed>
      </div>
    );
  }
  const rows: TableCell[][] = heads.data.map((head) => [
    { text: head.name },
    {
      text:
        head.kind === "percent"
          ? `Percentage of ${head.basis === "basic" ? "Basic Salary" : "Total Salary"}`
          : "Fixed amount",
    },
    {
      text: head.kind === "percent" ? `${trimPercent(head.amount)}%` : fmtMoney(head.amount),
    },
    { text: fmtDay(appliedFrom(head.effectiveFrom)), quiet: true },
    { text: head.active ? "Active" : "Stopped", status: true },
    {
      text: "Actions",
      node: <RowActions head={head} siblings={heads.data} />,
    },
  ]);
  return (
    <div className={styles.card}>
      <div className={styles.panelHead}>
        <p className={styles.panelLede}>
          We take these after PF and ESI. The latest saved rule is the one that applies. A rule
          applies from the first salary month whose first day is on or after its start date.
        </p>
        <HeadDialog className={styles.addButton} name="Add deduction" trigger="Add deduction" />
      </div>
      {rows.length === 0 ? (
        <EmptyState art="setup" title={HEADS_EMPTY_TITLE} description={HEADS_EMPTY_GUIDANCE} />
      ) : (
        <DataTable
          label="Deduction heads table"
          columns={[
            "Deduction name",
            "Deduction type",
            "Amount",
            "Starts from",
            "Status",
            "Actions",
          ]}
          rows={rows}
        />
      )}
    </div>
  );
}

function trimPercent(text: string): string {
  const value = Number(text);
  return Number.isFinite(value) ? String(value) : text;
}

/** The add/edit dialog host: the trigger, the native dialog, and the form
 *  inside. `head` absent is the add flow; present is the edit flow. */
function HeadDialog({
  head,
  name,
  className,
  trigger,
}: {
  head?: DeductionHeadView;
  name: string;
  className: string;
  trigger: ReactNode;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [openCount, setOpenCount] = useState(0);
  return (
    <>
      <button
        type="button"
        className={className}
        onClick={() => {
          setOpenCount((count) => count + 1);
          dialogRef.current?.showModal();
        }}
        aria-haspopup="dialog"
        aria-label={name}
        title={head === undefined ? undefined : "Edit"}
      >
        {trigger}
      </button>
      <dialog
        ref={dialogRef}
        className={dialogStyles.dialog}
        aria-label={name}
        onClick={(event) => {
          if (event.target === dialogRef.current) dialogRef.current?.close();
        }}
      >
        {openCount > 0 ? (
          <HeadForm key={openCount} head={head} close={() => dialogRef.current?.close()} />
        ) : null}
      </dialog>
    </>
  );
}

/** One row's actions: edit (active rows), resume (stopped rows), delete.
 *  Every label carries the start date, because a name may hold several dated
 *  revisions and the icon alone cannot tell them apart. */
function RowActions({
  head,
  siblings,
}: {
  head: DeductionHeadView;
  siblings: DeductionHeadView[];
}) {
  const revision = `${head.name} from ${fmtDay(appliedFrom(head.effectiveFrom))}`;
  return (
    <span className={styles.actions}>
      {head.active ? (
        <>
          <HeadDialog
            head={head}
            name={`Edit ${revision}`}
            className={styles.iconButton}
            trigger={<Pencil size={15} aria-hidden="true" />}
          />
          <StopControl head={head} />
        </>
      ) : (
        <ResumeControl head={head} />
      )}
      <DeleteControl head={head} siblings={siblings} />
    </span>
  );
}

/** Resume re-enacts the retired revision through its own route; the row's
 *  status flips on the revalidated read. */
function ResumeControl({ head }: { head: DeductionHeadView }) {
  const fetcher = useFetcher<typeof adminPayrollAction>();
  const busy = fetcher.state !== "idle";
  const data = fetcher.data;
  const failure =
    data !== undefined && data.kind === "head-resume" && data.state === "error"
      ? data.message
      : null;
  return (
    <fetcher.Form method="post" className={styles.inlineForm}>
      <input type="hidden" name="intent" value="head-resume" />
      <input type="hidden" name="headId" value={head.id} />
      <button
        type="submit"
        className={styles.iconButton}
        aria-label={`Resume ${head.name} from ${fmtDay(appliedFrom(head.effectiveFrom))}`}
        title="Resume"
        disabled={busy}
      >
        {busy ? <Spinner size={13} /> : <Play size={15} aria-hidden="true" />}
      </button>
      {failure === null ? null : (
        <span role="alert" className={styles.rowError}>
          {failure}
        </span>
      )}
    </fetcher.Form>
  );
}

/**
 * What removing this dated revision actually changes. Two siblings matter:
 * the nearest older revision (it takes over only when it is still active —
 * the run resolver never falls back to a retired one) and any newer revision
 * (its months keep deducting, so nothing stops "from now on").
 */
function deleteHint(head: DeductionHeadView, siblings: DeductionHeadView[]): string {
  const sameName = siblings
    .filter((other) => other.name === head.name && other.id !== head.id)
    .sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom));
  const older = sameName.filter((other) => other.effectiveFrom < head.effectiveFrom).at(-1);
  const newer = sameName.find((other) => other.effectiveFrom > head.effectiveFrom);
  const lines = [
    "This dated rule will be removed.",
    "Payslips that have already been paid will not change.",
  ];
  if (older?.active === true) {
    lines.push(
      `Months from ${fmtDay(appliedFrom(older.effectiveFrom))} will use the older rule (${figureOf(older)}).`,
    );
  }
  if (newer !== undefined) {
    lines.push(
      `Months before ${fmtDay(appliedFrom(newer.effectiveFrom))} will no longer deduct it.`,
    );
  } else if (older?.active !== true) {
    lines.push("No rule with this name will apply after it is removed.");
  }
  return lines.join("\n");
}

function figureOf(head: DeductionHeadView): string {
  return head.kind === "percent" ? `${trimPercent(head.amount)}%` : fmtMoney(head.amount);
}

/**
 * Stop keeps the dated row and resumes later; it is the safe way to retire a
 * rule. Delete removes the row, so the two are different actions.
 */
function StopControl({ head }: { head: DeductionHeadView }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [confirm, setConfirm] = useState(false);
  const fetcher = useFetcher<typeof adminPayrollAction>();
  const busy = fetcher.state !== "idle";
  const data = fetcher.data;
  const failure =
    data !== undefined && data.kind === "head-deactivate" && data.state === "error"
      ? data.message
      : null;
  return (
    <>
      <button
        type="button"
        className={styles.iconButton}
        onClick={() => {
          setConfirm(false);
          dialogRef.current?.showModal();
        }}
        aria-haspopup="dialog"
        aria-label={`Stop ${head.name} from ${fmtDay(appliedFrom(head.effectiveFrom))}`}
        title="Stop"
      >
        <CircleStop size={15} aria-hidden="true" />
      </button>
      <dialog
        ref={dialogRef}
        className={dialogStyles.dialog}
        aria-labelledby={titleId}
        onClick={(event) => {
          if (event.target === dialogRef.current) dialogRef.current?.close();
        }}
      >
        <fetcher.Form method="post" className={dialogStyles.dialogForm}>
          <input type="hidden" name="intent" value="head-deactivate" />
          <input type="hidden" name="headId" value={head.id} />
          <h3 id={titleId} className={dialogStyles.dialogTitle}>
            Stop "{head.name}" from {fmtDay(appliedFrom(head.effectiveFrom))}?
          </h3>
          <p className={dialogStyles.dialogHint}>
            {
              "This rule stops applying to salary from the months it governs.\nPayslips that have already been paid will not change.\nYou can resume it later, or delete it for good."
            }
          </p>
          <label className={dialogStyles.switchRow}>
            <input
              type="checkbox"
              name="confirm"
              value="true"
              checked={confirm}
              onChange={(event) => setConfirm(event.target.checked)}
            />
            <span>I understand. Stop this deduction.</span>
          </label>
          {failure === null ? null : (
            <p className={dialogStyles.dialogError} role="alert">
              {failure}
            </p>
          )}
          <div className={dialogStyles.dialogActions}>
            <button
              type="button"
              className={dialogStyles.quietButton}
              onClick={() => dialogRef.current?.close()}
            >
              Cancel
            </button>
            <button type="submit" className={dialogStyles.saveButton} disabled={busy || !confirm}>
              {busy ? <Spinner size={13} /> : null}
              {busy ? "Stopping…" : "Stop deduction"}
            </button>
          </div>
        </fetcher.Form>
      </dialog>
    </>
  );
}

function DeleteControl({
  head,
  siblings,
}: {
  head: DeductionHeadView;
  siblings: DeductionHeadView[];
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [confirm, setConfirm] = useState(false);
  const fetcher = useFetcher<typeof adminPayrollAction>();
  const busy = fetcher.state !== "idle";
  const data = fetcher.data;
  const failure =
    data !== undefined && data.kind === "head-delete" && data.state === "error"
      ? data.message
      : null;
  const hint = deleteHint(head, siblings);
  return (
    <>
      <button
        type="button"
        className={`${styles.iconButton} ${styles.dangerButton}`}
        onClick={() => {
          setConfirm(false);
          dialogRef.current?.showModal();
        }}
        aria-haspopup="dialog"
        aria-label={`Delete ${head.name} from ${fmtDay(appliedFrom(head.effectiveFrom))}`}
        title="Delete"
      >
        <Trash2 size={15} aria-hidden="true" />
      </button>
      <dialog
        ref={dialogRef}
        className={dialogStyles.dialog}
        aria-labelledby={titleId}
        onClick={(event) => {
          if (event.target === dialogRef.current) dialogRef.current?.close();
        }}
      >
        <fetcher.Form method="post" className={dialogStyles.dialogForm}>
          <input type="hidden" name="intent" value="head-delete" />
          <input type="hidden" name="headId" value={head.id} />
          <h3 id={titleId} className={dialogStyles.dialogTitle}>
            Delete "{head.name}" from {fmtDay(appliedFrom(head.effectiveFrom))}?
          </h3>
          <p className={dialogStyles.dialogHint}>{hint}</p>
          <label className={dialogStyles.switchRow}>
            <input
              type="checkbox"
              name="confirm"
              value="true"
              checked={confirm}
              onChange={(event) => setConfirm(event.target.checked)}
            />
            <span>I understand. Delete this deduction.</span>
          </label>
          {failure === null ? null : (
            <p className={dialogStyles.dialogError} role="alert">
              {failure}
            </p>
          )}
          <div className={dialogStyles.dialogActions}>
            <button
              type="button"
              className={dialogStyles.quietButton}
              onClick={() => dialogRef.current?.close()}
            >
              Cancel
            </button>
            <button type="submit" className={dialogStyles.saveButton} disabled={busy || !confirm}>
              {busy ? <Spinner size={13} /> : null}
              {busy ? "Deleting…" : "Delete deduction"}
            </button>
          </div>
        </fetcher.Form>
      </dialog>
    </>
  );
}
