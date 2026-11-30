import type { ImportCounts } from "./employeeImportApi";
import type { ReviewFilter } from "./importReducer";
import { FilterChip } from "./FilterChip";
import styles from "./ImportSummaryBar.module.css";

/** The upload step's promise: "Up to 500 employees per file". */
const ROW_CAP = 500;

type Props = {
  counts: ImportCounts | null;
  checking: boolean;
  filter: ReviewFilter;
  onFilter: (filter: ReviewFilter) => void;
  removed: boolean;
  removedRow: number | null;
  /** The row put back by Undo, named so it is not silently off-page. */
  restoredRow: number | null;
  onUndoRemove: () => void;
};

/**
 * The review card's header: how many rows, and the chips that carry their own
 * counts (P2, P6). While a check is pending the count says "Checking…" rather
 * than showing a number that is about to change. A removed row is restored
 * from the inline line, not a toast.
 */
export function ImportSummaryBar({
  counts,
  checking,
  filter,
  onFilter,
  removed,
  removedRow,
  restoredRow,
  onUndoRemove,
}: Props) {
  return (
    <div className={styles.bar}>
      <div className={styles.head}>
        <div className={styles.titles}>
          <h2 id="review-heading" className={styles.heading}>
            Review employee details
          </h2>
          <p className={styles.counts} aria-live="polite">
            {checking || counts === null
              ? "Checking…"
              : `${counts.total} of ${Math.max(ROW_CAP, counts.total)}`}
          </p>
        </div>
        <div className={styles.chips} role="group" aria-label="Filter employees">
          <FilterChip
            label="All"
            count={checking ? null : counts?.total}
            pressed={filter === "all"}
            onClick={() => onFilter("all")}
          />
          <FilterChip
            label="Errors"
            count={checking ? null : counts?.error}
            pressed={filter === "errors"}
            onClick={() => onFilter("errors")}
          />
          <FilterChip
            label="Needs checking"
            count={checking ? null : counts?.warning}
            pressed={filter === "warnings"}
            onClick={() => onFilter("warnings")}
          />
          <FilterChip
            label="Ready"
            count={checking ? null : counts?.ready}
            pressed={filter === "ready"}
            onClick={() => onFilter("ready")}
          />
        </div>
      </div>
      {removed && removedRow !== null ? (
        <p className={styles.removed} aria-live="polite">
          Employee in row {removedRow} removed.{" "}
          <button type="button" className={styles.undo} onClick={onUndoRemove}>
            Undo
          </button>
        </p>
      ) : restoredRow !== null ? (
        <p className={styles.removed} aria-live="polite">
          Employee in row {restoredRow} restored.
        </p>
      ) : null}
    </div>
  );
}
