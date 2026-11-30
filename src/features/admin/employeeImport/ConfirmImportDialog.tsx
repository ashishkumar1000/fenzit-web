import { useCallback } from "react";
import { Info } from "lucide-react";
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
        Add {importCount} {importCount === 1 ? "employee" : "employees"}?
      </h3>
      <p id="confirm-body" className={styles.body}>
        {skippedCount > 0
          ? `${skippedCount} ${skippedCount === 1 ? "row has" : "rows have"} errors and will be skipped. You can correct them and add those employees later.`
          : "All employees will be added to your company."}
      </p>
      <section className={styles.invite} aria-labelledby="invite-label">
        <p id="invite-label" className={styles.legend}>
          Send invitation SMS
        </p>
        <div className={styles.options}>
          <label className={styles.option} data-selected={mode === "now"}>
            <input
              type="radio"
              name="invite-mode"
              value="now"
              checked={mode === "now"}
              onChange={() => onMode("now")}
              disabled={busy}
              className={styles.radio}
            />
            <span className={styles.optionText}>
              <span className={styles.optionHead}>
                <span className={styles.optionTitle}>Send now</span>
                <span className={styles.recommended}>Recommended</span>
              </span>
              <span className={styles.optionBody}>
                Each employee will receive an SMS invitation after their details are saved.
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
              disabled={busy}
              className={styles.radio}
            />
            <span className={styles.optionText}>
              <span className={styles.optionHead}>
                <span className={styles.optionTitle}>Send later</span>
              </span>
              <span className={styles.optionBody}>
                No SMS will be sent now. You can send invitations later from the Employees page.
              </span>
            </span>
          </label>
        </div>
      </section>
      <p className={styles.hint}>
        <Info size={16} className={styles.hintIcon} aria-hidden="true" />
        <span>
          We will check all employee details again before saving. Clicking the button twice will not
          add the same employees again.
        </span>
      </p>
      <div className={styles.actions}>
        <Button variant="secondary" onClick={onCancel} disabled={busy}>
          Cancel
        </Button>
        <Button onClick={() => onConfirm(mode)} disabled={busy}>
          {busy
            ? "Starting…"
            : `Add ${importCount} ${importCount === 1 ? "employee" : "employees"}`}
        </Button>
      </div>
    </dialog>
  );
}
