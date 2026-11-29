import type { BatchStatusView } from "./employeeImportApi";
import { doneCount } from "./batchCounts";
import styles from "./BatchProgress.module.css";

/** Milestones the live region speaks at (story 9 P5). */
const MILESTONES = [25, 50, 75] as const;

/**
 * Progress while the import runs. A determinate bar with ARIA values. The
 * polite live region speaks only at 25, 50 and 75 percent, so a screen reader
 * is not interrupted every poll.
 */
export function BatchProgress({ batch }: { batch: BatchStatusView }) {
  const done = doneCount(batch);
  const total = Math.max(batch.total, 1);
  const pct = Math.min(100, Math.round((done / total) * 100));
  const milestone = MILESTONES.filter((m) => pct >= m).pop();
  return (
    <section className={styles.section} aria-labelledby="progress-heading">
      <h2 id="progress-heading" className={styles.heading}>
        Importing {done} of {batch.total}…
      </h2>
      <div
        role="progressbar"
        className={styles.track}
        aria-label="Import progress"
        aria-valuemin={0}
        aria-valuemax={batch.total}
        aria-valuenow={done}
        aria-valuetext={`${done} of ${batch.total} imported`}
      >
        <div className={styles.fill} style={{ width: `${pct}%` }} />
      </div>
      <p className={styles.safe}>It is safe to leave this page. The import keeps going.</p>
      <p className={styles.sr} aria-live="polite">
        {milestone !== undefined ? `${milestone} percent done` : ""}
      </p>
    </section>
  );
}
