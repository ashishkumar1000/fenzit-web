import { useCallback } from "react";
import { Button } from "../../../../components/ui/Button";
import styles from "./UnsavedDialog.module.css";

/** Asked before leaving the settings with edits not saved. Escape = stay. */
export function UnsavedDialog({ onStay, onLeave }: { onStay: () => void; onLeave: () => void }) {
  const attach = useCallback((el: HTMLDialogElement | null) => {
    if (el !== null && !el.open) el.showModal();
  }, []);
  return (
    <dialog
      ref={attach}
      className={styles.dialog}
      aria-labelledby="unsaved-title"
      aria-describedby="unsaved-body"
      onCancel={(e) => {
        e.preventDefault();
        onStay();
      }}
    >
      <h3 id="unsaved-title" className={styles.title}>
        Leave without saving?
      </h3>
      <p id="unsaved-body" className={styles.body}>
        You changed some settings and did not save them. If you leave now, those changes are lost.
      </p>
      <div className={styles.actions}>
        <Button variant="secondary" onClick={onLeave}>
          Leave and lose changes
        </Button>
        <Button onClick={onStay} autoFocus>
          Stay and keep editing
        </Button>
      </div>
    </dialog>
  );
}
