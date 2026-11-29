// eslint-disable-next-line no-restricted-imports -- the effect opens the modal <dialog> and puts focus on the safe answer; UI lifecycle, not server data
import { useEffect, useId, useRef } from "react";
import { Button } from "../../../components/ui/Button";
import styles from "./LeaveDialog.module.css";

type LeaveDialogProps = {
  onStay: () => void;
  onLeave: () => void;
};

/**
 * Asks before leaving with a sheet that is not imported yet. A native
 * `<dialog>` opened with `showModal()`: the browser puts it in the top layer,
 * traps focus inside it and dims the page, so there is no backdrop div to
 * keep honest. Stay is the default choice — the safe answer holds initial
 * focus, Escape cancels the navigation, and so does a click on the backdrop.
 */
export function LeaveDialog({ onStay, onLeave }: LeaveDialogProps) {
  const titleId = useId();
  const copyId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const stayRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog === null) return;
    if (!dialog.open) dialog.showModal();
    // `showModal` moves focus to the first control — which is the destructive
    // one — so the safe answer takes it back.
    stayRef.current?.focus();
    return () => {
      if (dialog.open) dialog.close();
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      className={styles.dialog}
      role="alertdialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={copyId}
      onCancel={(event) => {
        // Escape: the ask is answered with "stay", never with a silent leave.
        event.preventDefault();
        onStay();
      }}
      onClick={(event) => {
        // A click on the dialog element itself is a backdrop click; clicks on
        // the panel bubble from a child. Dismissing loses nothing — the sheet
        // stays loaded.
        if (event.target === event.currentTarget) onStay();
      }}
    >
      <h2 id={titleId} className={styles.title}>
        Leave this import?
      </h2>
      <p id={copyId} className={styles.copy}>
        Your sheet is not imported yet. Leaving now loses the rows you loaded and the locations you
        fetched.
      </p>
      <div className={styles.actions}>
        <Button variant="secondary" onClick={onLeave}>
          Leave and lose changes
        </Button>
        <Button ref={stayRef} onClick={onStay}>
          Stay on this page
        </Button>
      </div>
    </dialog>
  );
}
