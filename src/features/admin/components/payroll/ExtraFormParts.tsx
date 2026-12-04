import type { ExtrasActionResult } from "../../extrasAction";
import { Spinner } from "../../../../components/ui/Spinner";
import dialogStyles from "../JobSettingsDialog.module.css";
import styles from "./ExtraFormParts.module.css";

/** The add dialog's success view: the saved sentence, Add another, Close. */
export function ExtraSaved({
  titleId,
  message,
  close,
  addAnother,
}: {
  titleId: string;
  message: string;
  close: () => void;
  addAnother: () => void;
}) {
  return (
    <div className={dialogStyles.dialogForm}>
      <h3 id={titleId} className={dialogStyles.dialogTitle}>
        Extra payment saved
      </h3>
      <p className={dialogStyles.savedMark} role="status">
        {message}
      </p>
      <div className={dialogStyles.dialogActions}>
        <button type="button" className={dialogStyles.quietButton} onClick={close}>
          Close
        </button>
        <button type="button" className={dialogStyles.saveButton} onClick={addAnother}>
          Add another
        </button>
      </div>
    </div>
  );
}

/**
 * The form's foot: a refusal (with "Open the existing line" for a Staged
 * duplicate), the over-salary question (Save posts `confirmOver=true`, Go
 * back returns to the form), or the plain Cancel / Save pair.
 */
export function ExtraFormFooter({
  error,
  confirmMessage,
  busy,
  saveBlocked,
  close,
  goBack,
  openExisting,
}: {
  error: ExtrasActionResult | null;
  confirmMessage: string | null;
  busy: boolean;
  /** The recovery's acknowledgment is not ticked yet (said next to it). */
  saveBlocked: boolean;
  close: () => void;
  goBack: () => void;
  openExisting: (lineId: string) => void;
}) {
  const existing = error?.existingLineId;
  return (
    <>
      {error !== null ? (
        <div className={styles.errorBlock} role="alert">
          <p className={dialogStyles.dialogError}>{error.message}</p>
          {existing !== undefined ? (
            <button
              type="button"
              className={styles.linkButton}
              onClick={() => openExisting(existing)}
            >
              Open the existing line
            </button>
          ) : null}
        </div>
      ) : null}
      {confirmMessage !== null ? (
        <div className={styles.confirm} role="alert">
          <p className={styles.confirmText}>{confirmMessage}</p>
          <div className={dialogStyles.dialogActions}>
            <button type="button" className={dialogStyles.quietButton} onClick={goBack}>
              Go back
            </button>
            <button
              type="submit"
              name="confirmOver"
              value="true"
              className={dialogStyles.saveButton}
              disabled={busy}
            >
              Save
            </button>
          </div>
        </div>
      ) : (
        <div className={dialogStyles.dialogActions}>
          <button
            type="button"
            className={dialogStyles.quietButton}
            onClick={close}
            disabled={busy}
          >
            Cancel
          </button>
          <button
            type="submit"
            className={dialogStyles.saveButton}
            disabled={busy || saveBlocked}
            aria-busy={busy ? true : undefined}
          >
            {busy ? <Spinner size={13} /> : null}
            {busy ? "Saving…" : "Save"}
          </button>
        </div>
      )}
    </>
  );
}
