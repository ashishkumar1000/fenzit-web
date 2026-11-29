import { useRef, useState } from "react";
import { ApiError } from "../../../services/api";
import { messageForError } from "../../../utils/errorMessages";
import { Button } from "../../../components/ui/Button";
import { newIdempotencyKey } from "./importKey";
import { undoImport, type BatchStatusView, type UndoBlocker } from "./employeeImportApi";
import { blockerText } from "./undoText";
import styles from "./UndoImportSection.module.css";

type Props = {
  token: string;
  batch: BatchStatusView;
  /** Called after an undo (or an already-undone reply) so the page reloads the batch. */
  onUndone: () => void;
};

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
      if (error instanceof ApiError && error.errorCode === "IMPORT_UNDO_BLOCKED") {
        const body = error.body as { blockers?: UndoBlocker[] } | undefined;
        setBlockers(Array.isArray(body?.blockers) ? body.blockers : []);
        setMessage(
          "These people are already in use, so the import cannot be undone. Nothing was changed.",
        );
        close();
      } else if (error instanceof ApiError && error.errorCode === "IMPORT_ALREADY_UNDONE") {
        setDone(0);
        setOpen(false);
        onUndone();
      } else {
        setMessage(messageForError(error));
      }
    } finally {
      setBusy(false);
    }
  }

  if (done !== null || batch.status === "undone") {
    return (
      <p className={styles.note}>This import was undone. The employees added by it were removed.</p>
    );
  }
  if (!canUndo) return null;

  return (
    <section className={styles.section} aria-labelledby="undo-heading">
      <h2 id="undo-heading" className={styles.heading}>
        Undo this import
      </h2>
      <p className={styles.muted}>
        Removes the employees this import added, if none of them is in use.
      </p>
      <Button variant="secondary" ref={opener} onClick={() => setOpen(true)} disabled={busy}>
        Undo this import
      </Button>
      {message !== null ? (
        <p className={styles.alert} role="alert">
          {message}
        </p>
      ) : null}
      {blockers.length > 0 ? (
        <p className={styles.alert}>Blocked by: {blockerText(blockers)}</p>
      ) : null}
      {open ? (
        <div
          className={styles.confirm}
          role="group"
          aria-label="Confirm undo"
          tabIndex={-1}
          ref={(el) => el?.focus()}
        >
          <p className={styles.title}>Undo this import?</p>
          <p className={styles.muted}>
            All {batch.created} {batch.created === 1 ? "employee" : "employees"} added by this
            import will be removed from your company. Invite SMS already sent cannot be taken back.
            You can import them again later.
          </p>
          <div className={styles.actions}>
            <Button variant="secondary" onClick={close} disabled={busy}>
              Keep employees
            </Button>
            <Button onClick={confirmUndo} disabled={busy}>
              {busy ? "Undoing…" : "Undo import"}
            </Button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
