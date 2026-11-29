import { useState } from "react";
import { Link } from "react-router";
import { messageForError } from "../../../utils/errorMessages";
import { fetchHistory, type HistoryItem, type HistoryPage } from "./employeeImportApi";
import styles from "./ImportHistory.module.css";

const STATUS_COPY: Record<HistoryItem["status"], string> = {
  running: "Running",
  done: "Done",
  interrupted: "Stopped",
  undone: "Undone",
};

/** Past imports with keyset "Load more" (story 9 scope 4). */
export function ImportHistory({ token, initial }: { token: string; initial: HistoryPage }) {
  const [items, setItems] = useState<HistoryItem[]>(initial.items);
  const [cursor, setCursor] = useState<string | null>(initial.nextCursor);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function loadMore() {
    if (cursor === null) return;
    setBusy(true);
    setError(null);
    try {
      const page = await fetchHistory(token, cursor);
      setItems((prev) => [...prev, ...page.items]);
      setCursor(page.nextCursor);
    } catch (err) {
      setError(messageForError(err));
    } finally {
      setBusy(false);
    }
  }

  if (items.length === 0) {
    return <p className={styles.muted}>No imports yet.</p>;
  }

  return (
    <section className={styles.section} aria-labelledby="history-heading">
      <h2 id="history-heading" className={styles.heading}>
        Past imports
      </h2>
      <ul className={styles.list}>
        {items.map((item) => (
          <li key={item.batchId} className={styles.row}>
            <Link to={`/admin/company/employees/import/${item.batchId}`} className={styles.link}>
              {item.fileName}
            </Link>
            <span className={styles.meta}>
              {item.createdByName || "Unknown"} · {formatDate(item.createdAt)}
            </span>
            <span className={styles.counts}>
              {item.created} added · {item.skipped} skipped · {item.failed} failed
            </span>
            <span className={`${styles.pill} ${styles[item.status]}`}>
              {STATUS_COPY[item.status]}
            </span>
          </li>
        ))}
      </ul>
      {error !== null ? (
        <p className={styles.alert} role="alert">
          {error}{" "}
          <button type="button" className={styles.more} onClick={loadMore} disabled={busy}>
            Try again
          </button>
        </p>
      ) : null}
      {cursor !== null && error === null ? (
        <button type="button" className={styles.more} onClick={loadMore} disabled={busy}>
          {busy ? "Loading…" : "Load more"}
        </button>
      ) : null}
    </section>
  );
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}
