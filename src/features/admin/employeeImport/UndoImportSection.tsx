import { useRef, useState } from "react";
import { Button } from "../../../components/ui/Button";
import { newIdempotencyKey } from "./importKey";
import { undoImport, type BatchStatusView, type UndoBlocker } from "./employeeImportApi";
import { blockerText } from "./undoText";
import { undoFailure } from "./undoFailure";
import styles from "./UndoImportSection.module.css";

type Props = {
  token: string;
  batch: BatchStatusView;
  /** Called after an undo (or an already-undone reply) so the page reloads the batch. */
  onUndone: () => void;
};

/** Stable, so the confirm panel takes focus once when it opens, not on every re-render. */
const focusConfirm = (node: HTMLDivElement | null) => node?.focus();

/** The undo action on a finished batch (story 9 scope 5, P4). */
export function UndoImportSection({ token, batch, onUndone }: Props) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [blockers, setBlockers] = useState<UndoBlocker[]>([]);
  const [key, setKey] = useState<string | null>(null);
  const [done, setDone] = useState<number | null>(null);
  const opener = useRef<HTMLButtonElement>(null);

  const canUndo = (batch.status === "done" || batch.status === "interrupted") && batch.created > 0;

  function close() {
    setOpen(false);
    opener.current?.focus();
  }

  function closeAfterRefusal() {
    setOpen(false);
    // Both state updates commit before this macrotask, so the opener is enabled again.
    window.setTimeout(() => opener.current?.focus(), 0);
  }

  async function confirmUndo() {
    setBusy(true);
    setMessage(null);
    setBlockers([]);
    const idempotencyKey = key ?? newIdempotencyKey();
    setKey(idempotencyKey);
    try {
      const result = await undoImport(token, batch.batchId, idempotencyKey);
      setDone(result.removed);
      setOpen(false);
      onUndone();
    } catch (error) {
      const failure = undoFailure(error);
      if (failure.kind === "already") {
        setDone(0);
        setOpen(false);
        onUndone();
      } else {
        setMessage(failure.message);
        setBlockers(failure.kind === "blocked" ? failure.blockers : []);
        closeAfterRefusal();
      }
    } finally {
      setBusy(false);
    }
  }

  if (done !== null || batch.status === "undone") {
    return (
      <p className={styles.note}>
        This import has been reversed. All employees added through it have been removed.
      </p>
    );
  }
  if (!canUndo) return null;

  return (
    <section className={styles.section} aria-labelledby="undo-heading">
      <h2 id="undo-heading" className={styles.heading}>
        Undo employee import
      </h2>
      <p className={styles.muted}>
        This will remove all employees added through this import. You cannot undo this if any of
        these employees have already logged in, received a job or marked their attendance.
      </p>
      <div className={styles.undoRow}>
        <Button
          variant="secondary"
          ref={opener}
          onClick={() => setOpen(true)}
          disabled={busy}
          className={styles.undoButton}
        >
          Undo import
        </Button>
        <span className={styles.muted}>
          You can undo this import only while none of these employees has started using Fenzit.
        </span>
      </div>
      {message !== null ? (
        <p className={styles.alert} role="alert">
          {message}
        </p>
      ) : null}
      {blockers.length > 0 ? (
        <p className={styles.alert}>
          Cannot undo because these employees are already using Fenzit: {blockerText(blockers)}
        </p>
      ) : null}
      {open ? (
        <div
          className={styles.confirm}
          role="group"
          aria-label="Confirm removal"
          tabIndex={-1}
          ref={focusConfirm}
        >
          <p className={styles.title}>Undo this import?</p>
          <p className={styles.muted}>
            All {batch.created} {batch.created === 1 ? "employee" : "employees"} added through this
            import will be removed from your company. Any invitation SMS already sent cannot be
            taken back. You can add these employees again later.
          </p>
          <div className={styles.actions}>
            <Button variant="secondary" onClick={close} disabled={busy}>
              Keep employees
            </Button>
            <Button onClick={confirmUndo} disabled={busy}>
              {busy ? "Reversing import…" : "Undo import"}
            </Button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
