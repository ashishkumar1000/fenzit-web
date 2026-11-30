import { useCallback } from "react";
import { Button } from "./Button";
import styles from "./UnsavedDialog.module.css";

type Props = {
  /** The question in the heading. */
  title?: string;
  /** What the user will lose, in plain English. */
  body?: string;
  /** The label on the leave button. */
  leaveLabel?: string;
  /** The label on the stay button. */
  stayLabel?: string;
  onStay: () => void;
  onLeave: () => void;
};

/** Asked before leaving a screen with unsaved work. Escape = stay. */
export function UnsavedDialog({
  title = "Leave without saving?",
  body = "You changed some settings and did not save them. If you leave now, those changes are lost.",
  leaveLabel = "Leave and lose changes",
  stayLabel = "Stay and keep editing",
  onStay,
  onLeave,
}: Props) {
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
        {title}
      </h3>
      <p id="unsaved-body" className={styles.body}>
        {body}
      </p>
      <div className={styles.actions}>
        <Button variant="secondary" onClick={onLeave}>
          {leaveLabel}
        </Button>
        <Button onClick={onStay} autoFocus>
          {stayLabel}
        </Button>
      </div>
    </dialog>
  );
}
