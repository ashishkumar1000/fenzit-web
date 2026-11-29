import { useRef, useState } from "react";
import { Link } from "react-router";
import { messageForError } from "../../../utils/errorMessages";
import {
  downloadFailedRows,
  fetchHistory,
  type HistoryItem,
  type HistoryPage,
} from "./employeeImportApi";
import { saveBlob } from "./saveBlob";
import { FilterChip } from "./FilterChip";
import { HistoryUndoPanel } from "./HistoryUndo";
import styles from "./ImportHistory.module.css";

const STATUS_COPY: Record<HistoryItem["status"], string> = {
  running: "Running",
  done: "Done",
  interrupted: "Stopped",
  undone: "Undone",
};

type Filter = "all" | "running" | "done" | "stopped" | "undone";

const CHIPS: { value: Filter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "running", label: "Running" },
  { value: "done", label: "Done" },
  { value: "stopped", label: "Stopped" },
  { value: "undone", label: "Undone" },
];

function matches(item: HistoryItem, filter: Filter): boolean {
  if (filter === "all") return true;
  if (filter === "stopped") return item.status === "interrupted";
  return item.status === filter;
}

/** Past imports with keyset "Load more" (story 9 scope 4), filtered as loaded. */
export function ImportHistory({ token, initial }: { token: string; initial: HistoryPage }) {
  const [items, setItems] = useState<HistoryItem[]>(initial.items);
  const [cursor, setCursor] = useState<string | null>(initial.nextCursor);
  const [busy, setBusy] = useState(false);
  const [filter, setFilter] = useState<Filter>("all");
  const [undoFor, setUndoFor] = useState<string | null>(null);
  const undoTrigger = useRef<HTMLButtonElement | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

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

  async function download(item: HistoryItem) {
    setNotice(null);
    try {
      saveBlob(await downloadFailedRows(token, item.batchId), "fenzit-employees-failed-rows.xlsx");
    } catch (err) {
      setNotice(messageForError(err));
    }
  }

  if (items.length === 0) {
    return (
      <section id="recent-imports" className={styles.section} aria-labelledby="history-heading">
        <div className={styles.titles}>
          <h2 id="history-heading" className={styles.heading}>
            Recent imports
          </h2>
          <p className={styles.muted}>No imports yet.</p>
        </div>
      </section>
    );
  }

  const visible = items.filter((item) => matches(item, filter));
  const count = (value: Filter) =>
    value === "all" ? items.length : items.filter((item) => matches(item, value)).length;

  return (
    <section id="recent-imports" className={styles.section} aria-labelledby="history-heading">
      <header className={styles.head}>
        <div className={styles.titles}>
          <h2 id="history-heading" className={styles.heading}>
            Recent imports
          </h2>
          <p className={styles.muted}>
            The latest employee imports for this company, newest first.
          </p>
        </div>
        <div className={styles.filters} role="group" aria-label="Filter imports">
          {CHIPS.map((chip) => (
            <FilterChip
              key={chip.value}
              label={chip.label}
              count={count(chip.value)}
              pressed={filter === chip.value}
              onClick={() => setFilter(chip.value)}
            />
          ))}
        </div>
      </header>

      {visible.length === 0 ? (
        <p className={styles.empty}>No imports match this filter in the imports loaded so far.</p>
      ) : (
        <ul className={styles.table}>
          <li className={styles.headRow} aria-hidden="true">
            <span>When</span>
            <span>File</span>
            <span>By</span>
            <span>Result</span>
            <span>Status</span>
            <span>Action</span>
          </li>
          {visible.map((item) => {
            const loaded = item.status === "running";
            const canUndo = !loaded && item.status !== "undone" && item.created > 0;
            const hasAction = loaded || item.failed + item.skipped > 0 || canUndo;
            return (
              <li key={item.batchId} className={styles.item}>
                <div className={styles.row}>
                  <span className={styles.when}>{formatDate(item.createdAt)}</span>
                  <Link
                    to={`/admin/company/employees/import/${item.batchId}`}
                    className={styles.file}
                  >
                    {item.fileName}
                  </Link>
                  <span className={styles.by}>{item.createdByName || "Unknown"}</span>
                  <span className={styles.result}>
                    {loaded
                      ? `${item.created} of ${item.total} added so far`
                      : `${item.created} added · ${item.skipped} skipped · ${item.failed} failed` +
                        (item.status === "undone" && item.undoneByName
                          ? ` · undone by ${item.undoneByName}`
                          : "")}
                  </span>
                  <span className={styles.pill} data-status={item.status}>
                    {STATUS_COPY[item.status]}
                  </span>
                  <span className={styles.action}>
                    {loaded ? (
                      <Link
                        to={`/admin/company/employees/import/${item.batchId}`}
                        className={styles.actionLink}
                      >
                        View progress
                      </Link>
                    ) : null}
                    {item.failed + item.skipped > 0 ? (
                      <button
                        type="button"
                        className={styles.actionLink}
                        onClick={() => download(item)}
                      >
                        Download failed rows
                      </button>
                    ) : null}
                    {canUndo ? (
                      <button
                        type="button"
                        className={styles.actionLink}
                        aria-expanded={undoFor === item.batchId}
                        ref={undoFor === item.batchId ? undoTrigger : undefined}
                        onClick={() => setUndoFor(undoFor === item.batchId ? null : item.batchId)}
                      >
                        Undo
                      </button>
                    ) : null}
                    {hasAction ? null : <span className={styles.muted}>—</span>}
                  </span>
                </div>
                {undoFor === item.batchId ? (
                  <HistoryUndoPanel
                    token={token}
                    item={item}
                    onClose={() => {
                      setUndoFor(null);
                      undoTrigger.current?.focus();
                    }}
                    onUndone={() =>
                      setItems((prev) =>
                        prev.map((row) =>
                          row.batchId === item.batchId ? { ...row, status: "undone" } : row,
                        ),
                      )
                    }
                  />
                ) : null}
              </li>
            );
          })}
        </ul>
      )}

      {notice !== null ? (
        <p className={styles.alert} role="alert">
          {notice}
        </p>
      ) : null}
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
      {filter !== "all" ? (
        <p className={styles.note}>Filtering the imports loaded so far.</p>
      ) : null}
    </section>
  );
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}
