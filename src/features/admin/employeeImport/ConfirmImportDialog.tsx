import { useCallback, useState } from "react";
import { Button } from "../../../components/ui/Button";
import type { InviteMode } from "./employeeImportApi";
import styles from "./ConfirmImportDialog.module.css";

type Props = {
  /** Rows that will be imported: ready + warnings. */
  importCount: number;
  /** Rows that have errors and will be skipped. */
  skippedCount: number;
  busy: boolean;
  onConfirm: (mode: InviteMode) => void;
  onCancel: () => void;
};

/**
 * The confirm dialog (story 9 scope). The SMS choice defaults to "now".
 * Escape cancels. The confirm button is disabled while the request is in
 * flight, so one click means one request.
 */
export function ConfirmImportDialog({
  importCount,
  skippedCount,
  busy,
  onConfirm,
  onCancel,
}: Props) {
  const [mode, setMode] = useState<InviteMode>("now");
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
        Import {importCount} {importCount === 1 ? "employee" : "employees"}?
      </h3>
      <p id="confirm-body" className={styles.body}>
        {skippedCount > 0
          ? `${skippedCount} ${skippedCount === 1 ? "row" : "rows"} with errors will be skipped.`
          : "No rows will be skipped."}
      </p>
      <fieldset className={styles.fieldset} disabled={busy}>
        <legend className={styles.legend}>Invite SMS</legend>
        <label className={styles.option}>
          <input
            type="radio"
            name="invite-mode"
            value="now"
            checked={mode === "now"}
            onChange={() => setMode("now")}
          />
          Send invite SMS now
        </label>
        <label className={styles.option}>
          <input
            type="radio"
            name="invite-mode"
            value="later"
            checked={mode === "later"}
            onChange={() => setMode("later")}
          />
          Send invites later
        </label>
      </fieldset>
      <div className={styles.actions}>
        <Button variant="secondary" onClick={onCancel} disabled={busy}>
          Keep reviewing
        </Button>
        <Button onClick={() => onConfirm(mode)} disabled={busy} autoFocus>
          {busy
            ? "Starting import…"
            : `Import ${importCount} ${importCount === 1 ? "employee" : "employees"}`}
        </Button>
      </div>
    </dialog>
  );
}
