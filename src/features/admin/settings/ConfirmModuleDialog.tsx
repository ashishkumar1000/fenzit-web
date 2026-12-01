import { useId, useRef } from "react";
import { EyeOff, Eye } from "lucide-react";
import type { ModuleChangeCopy } from "./settingsCopy";
import styles from "./ConfirmModuleDialog.module.css";

/**
 * The confirmation an enable or disable asks for. A native modal `<dialog>`:
 * the top layer, focus containment, `::backdrop` and Escape come from the
 * element, and the browser hands focus back to the switch that opened it.
 *
 * The buttons are a `method="dialog"` form, so the choice travels back as
 * `returnValue` — the guide's pattern — and the save runs after the dialog has
 * closed, never from a click inside it.
 */
export function ConfirmModuleDialog({
  copy,
  busy = false,
  onCancel,
  onConfirm,
}: {
  copy: ModuleChangeCopy;
  /** A save from an earlier confirmation is still in flight. */
  busy?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const bodyId = useId();
  const noteId = useId();
  // One close, one answer: the native close event fires for Escape, the
  // backdrop and both buttons, and only the first may decide.
  const answered = useRef(false);

  const turningOff = copy.direction === "off";

  return (
    <dialog
      ref={(el) => {
        dialogRef.current = el;
        if (el !== null && !el.open) {
          el.returnValue = "";
          el.showModal();
        }
      }}
      className={styles.dialog}
      aria-labelledby={titleId}
      aria-describedby={copy.note === null ? bodyId : `${bodyId} ${noteId}`}
      onClose={(event) => {
        // This dialog is often mounted inside the exceptions sheet's own
        // <dialog>. A close that reached the sheet would dismiss the roster the
        // owner is still working in, so it stops here.
        event.stopPropagation();
        if (answered.current) return;
        answered.current = true;
        if (event.currentTarget.returnValue === "confirm") onConfirm();
        else onCancel();
      }}
      // The panel carries the padding, so only a genuine backdrop press lands
      // on the element itself.
      onClick={(event) => {
        // The element is also the target for its own padding, but the panel
        // carries that padding, so a hit on the element itself is the backdrop.
        if (event.target === event.currentTarget) event.currentTarget.close();
      }}
    >
      <form method="dialog" className={styles.panel}>
        <div className={styles.head}>
          <span className={styles.chip} aria-hidden="true">
            {turningOff ? (
              <EyeOff size={20} strokeWidth={1.75} />
            ) : (
              <Eye size={20} strokeWidth={1.75} />
            )}
          </span>
          <h1 id={titleId} className={styles.title}>
            {copy.title}
          </h1>
        </div>
        <p id={bodyId} className={styles.body}>
          {copy.body}
        </p>
        {copy.note !== null ? (
          <p id={noteId} className={styles.note}>
            {copy.note}
          </p>
        ) : null}
        <div className={styles.actions}>
          {/* Escape and the backdrop are the same answer as this button. */}
          <button type="submit" value="cancel" className={styles.cancel} autoFocus>
            Cancel
          </button>
          <button
            type="submit"
            value="confirm"
            className={styles.confirm}
            aria-busy={busy || undefined}
          >
            {copy.confirmLabel}
          </button>
        </div>
      </form>
    </dialog>
  );
}
