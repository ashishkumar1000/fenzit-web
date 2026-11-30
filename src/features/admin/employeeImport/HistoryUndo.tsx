import { useCallback, useState } from "react";
import { Info } from "lucide-react";
import { newIdempotencyKey } from "./importKey";
import { undoImport, type HistoryItem, type UndoBlocker } from "./employeeImportApi";
import { blockerText } from "./undoText";
import { undoFailure } from "./undoFailure";
import styles from "./HistoryUndo.module.css";

type Props = {
  token: string;
  item: HistoryItem;
  onClose: () => void;
  onUndone: () => void;
};

/**
 * The undo panel under a history row (story 9 scope 5). All-or-nothing, so it
 * says how many employees go before the click; a refusal names the people who
 * are already in use. The key is reused if the first attempt fails.
 */
export function HistoryUndoPanel({ token, item, onClose, onUndone }: Props) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [blockers, setBlockers] = useState<UndoBlocker[]>([]);
  const [key, setKey] = useState<string | null>(null);
  const employees = item.created === 1 ? "employee" : "employees";
  // One stable callback: a new ref identity each render would re-focus the
  // panel and steal focus from the button the user just pressed.
  const focusPanel = useCallback((el: HTMLDivElement | null) => {
    if (el !== null) el.focus();
  }, []);

  async function confirmUndo() {
    setBusy(true);
    setMessage(null);
    setBlockers([]);
    const idempotencyKey = key ?? newIdempotencyKey();
    setKey(idempotencyKey);
    try {
      await undoImport(token, item.batchId, idempotencyKey);
      onClose();
      onUndone();
    } catch (error) {
      const failure = undoFailure(error);
      if (failure.kind === "already") {
        onClose();
        onUndone();
      } else {
        setMessage(failure.message);
        setBlockers(failure.kind === "blocked" ? failure.blockers : []);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className={styles.panel}
      role="group"
      aria-label="Confirm removal"
      tabIndex={-1}
      ref={focusPanel}
    >
      <p className={styles.text}>
        <Info size={16} className={styles.icon} aria-hidden="true" />
        <span>
          Undoing this import will remove the {item.created} {employees} it added. You cannot undo
          it if any of these employees have logged in, received a job or marked attendance.
        </span>
      </p>
      <div className={styles.actions}>
        <button type="button" className={styles.secondary} onClick={onClose} disabled={busy}>
          Keep employees
        </button>
        <button type="button" className={styles.undo} onClick={confirmUndo} disabled={busy}>
          {busy ? "Reversing import…" : "Undo import"}
        </button>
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
    </div>
  );
}
