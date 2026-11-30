import { useCallback } from "react";
import { Button } from "../../../components/ui/Button";
import type { InviteMode } from "./employeeImportApi";
import styles from "./ConfirmImportDialog.module.css";

type Props = {
  /** Rows that will be imported: ready + warnings. */
  importCount: number;
  /** Rows that have errors and will be skipped. */
  skippedCount: number;
  busy: boolean;
  /** The choice lives on the page, so closing the dialog on a refusal keeps it. */
  mode: InviteMode;
  onMode: (mode: InviteMode) => void;
  onConfirm: (mode: InviteMode) => void;
  onCancel: () => void;
};

/**
 * The confirm dialog (story 9 scope). One decision: invite SMS now or later,
 * with "now" recommended. Escape cancels. The confirm button is disabled while
 * the request is in flight, so one click means one request.
 */
export function ConfirmImportDialog({
  importCount,
  skippedCount,
  busy,
  mode,
  onMode,
  onConfirm,
  onCancel,
}: Props) {
  const attach = useCallback((el: HTMLDialogElement | null) => {
    if (el !== null && !el.open) el.showModal();
  }, []);

  return (
    <dialog
      ref={attach}
      className={styles.dialog}
      aria-labelledby="confirm-title"
      aria-describedby="confirm-body"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onCancel();
      }}
    >
      <h3 id="confirm-title" className={styles.title}>
        Import {importCount} {importCount === 1 ? "employee" : "employees"}
      </h3>
      <p id="confirm-body" className={styles.body}>
        {skippedCount > 0
          ? `${skippedCount} ${skippedCount === 1 ? "row has" : "rows have"} errors and will be skipped. You can fix them and import again later.`
          : "Every row will be imported."}
      </p>
      <fieldset className={styles.fieldset} disabled={busy}>
        <legend className={styles.legend}>Invite SMS</legend>
        <label className={styles.option} data-selected={mode === "now"}>
          <input
            type="radio"
            name="invite-mode"
            value="now"
            checked={mode === "now"}
            onChange={() => onMode("now")}
            className={styles.radio}
          />
          <span className={styles.optionText}>
            <span className={styles.optionTitle}>
              Send now
              <span className={styles.recommended}>Recommended</span>
            </span>
            <span className={styles.optionBody}>
              Each employee gets the invite SMS as soon as their row is saved.
            </span>
          </span>
        </label>
        <label className={styles.option} data-selected={mode === "later"}>
          <input
            type="radio"
            name="invite-mode"
            value="later"
            checked={mode === "later"}
            onChange={() => onMode("later")}
            className={styles.radio}
          />
          <span className={styles.optionText}>
            <span className={styles.optionTitle}>Send later</span>
            <span className={styles.optionBody}>
              No SMS now. Send invites from the Employees list when you are ready.
            </span>
          </span>
        </label>
      </fieldset>
      <p className={styles.hint}>
        Every row is checked again before it is saved. A second click will not create duplicates.
      </p>
      <div className={styles.actions}>
        <Button variant="secondary" onClick={onCancel} disabled={busy}>
          Cancel
        </Button>
        <Button onClick={() => onConfirm(mode)} disabled={busy}>
          {busy
            ? "Starting import…"
            : `Import ${importCount} ${importCount === 1 ? "employee" : "employees"}`}
        </Button>
      </div>
    </dialog>
  );
}
