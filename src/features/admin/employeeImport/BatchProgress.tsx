import { Link } from "react-router";
import { Clock, MessageSquare } from "lucide-react";
import type { BatchStatusView } from "./employeeImportApi";
import { doneCount } from "./batchCounts";
import { EMPLOYEES_PATH } from "./employeeTabs";
import { SeverityMark } from "./SeverityMark";
import { SummaryBand } from "./SummaryBand";
import styles from "./BatchProgress.module.css";

/** Milestones the live region speaks at (story 9 P5). */
const MILESTONES = [25, 50, 75] as const;

/**
 * Progress while the import runs: the job card (count, bar, counters, the
 * promise that it keeps running), then the rows added so far. The polite live
 * region speaks only at 25, 50 and 75 percent, so a screen reader is not
 * interrupted every poll.
 */
export function BatchProgress({ batch }: { batch: BatchStatusView }) {
  const done = doneCount(batch);
  const total = Math.max(batch.total, 1);
  const percent = Math.min(100, Math.round((done / total) * 100));
  const milestone = MILESTONES.filter((m) => percent >= m).pop();
  const createdRows = batch.rows.filter((r) => r.status === "created");
  const recent = createdRows.slice(-4);
  const percentLabel = `${(done / total) * 100 < 100 ? ((done / total) * 100).toFixed(1) : "100"}% complete`;
  return (
    <>
      <section className={styles.card} aria-labelledby="progress-heading">
        <div className={styles.headRow}>
          <h2 id="progress-heading" className={styles.heading}>
            {done} of {batch.total} rows
          </h2>
          <span className={styles.percent}>{percentLabel}</span>
        </div>
        <div
          role="progressbar"
          className={styles.track}
          aria-label="Import progress"
          aria-valuemin={0}
          aria-valuemax={batch.total}
          aria-valuenow={done}
          aria-valuetext={`${batch.created} added, ${batch.failed} failed, ${batch.skipped} skipped`}
        >
          <div className={styles.fill} style={{ width: `${percent}%` }} />
        </div>
        <SummaryBand
          items={[
            { label: "added", value: batch.created },
            { label: "skipped", value: batch.skipped },
            { label: "failed", value: batch.failed },
          ]}
        />
        <div className={styles.footerRow}>
          <p className={styles.safe}>
            <Clock size={16} aria-hidden="true" />
            <span>
              This keeps running if you leave the page. You can come back to it from Import history.
            </span>
          </p>
          <Link to={EMPLOYEES_PATH} className={styles.goLink}>
            Go to Employees
          </Link>
        </div>
        <p className={styles.sr} aria-live="polite">
          {milestone !== undefined ? `${milestone} percent done` : ""}
        </p>
      </section>

      {recent.length > 0 ? (
        <section className={styles.card} aria-labelledby="recent-heading">
          <h3 id="recent-heading" className={styles.recentHeading}>
            Added so far
          </h3>
          <ul className={styles.recentList}>
            {recent.map((row) => (
              <li key={row.rowNumber} className={styles.recentRow}>
                <SeverityMark level="ready" />
                <span className={styles.recentName}>{row.name ?? "Unnamed row"}</span>
                <span className={styles.recentRowNo}>Row {row.rowNumber}</span>
              </li>
            ))}
          </ul>
          <p className={styles.recentFoot}>
            Showing {recent.length} of {createdRows.length} added
          </p>
        </section>
      ) : null}

      <p className={styles.smsNote}>
        <MessageSquare size={16} aria-hidden="true" />
        <span>
          {batch.inviteMode === "now"
            ? "The invite SMS is sent after the last row is saved."
            : "Invites are set to send later. Send them from the Employees list."}
        </span>
      </p>
    </>
  );
}
