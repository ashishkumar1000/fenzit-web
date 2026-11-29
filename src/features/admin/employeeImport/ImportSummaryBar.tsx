import type { ImportCounts } from "./employeeImportApi";
import type { ReviewFilter } from "./importReducer";
import styles from "./ImportSummaryBar.module.css";

type Props = {
  counts: ImportCounts | null;
  checking: boolean;
  filter: ReviewFilter;
  onFilter: (filter: ReviewFilter) => void;
  removed: boolean;
  removedRow: number | null;
  onUndoRemove: () => void;
};

const CHIPS: { value: ReviewFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "errors", label: "Errors" },
  { value: "warnings", label: "Warnings" },
];

/**
 * The counts line and the filter chips (P2, P6). While a check is pending the
 * counts say "Checking…" rather than showing stale numbers. A removed row can
 * be put back with the inline Undo, not a toast.
 */
export function ImportSummaryBar({
  counts,
  checking,
  filter,
  onFilter,
  removed,
  removedRow,
  onUndoRemove,
}: Props) {
  return (
    <div className={styles.bar}>
      <p className={styles.counts} aria-live="polite">
        {checking || counts === null
          ? "Checking…"
          : `${counts.total} rows · ${counts.ready} ready · ${counts.warning} warnings · ${counts.error} errors`}
      </p>
      <div className={styles.chips} role="group" aria-label="Filter rows">
        {CHIPS.map((c) => (
          <button
            key={c.value}
            type="button"
            className={`${styles.chip} ${filter === c.value ? styles.chipOn : ""}`}
            aria-pressed={filter === c.value}
            onClick={() => onFilter(c.value)}
          >
            {c.label}
          </button>
        ))}
      </div>
      {removed && removedRow !== null ? (
        <p className={styles.removed} aria-live="polite">
          Row {removedRow} removed.{" "}
          <button type="button" className={styles.undo} onClick={onUndoRemove}>
            Undo
          </button>
        </p>
      ) : null}
    </div>
  );
}
