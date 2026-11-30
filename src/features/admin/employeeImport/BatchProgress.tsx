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
  const percentLabel = `${(done / total) * 100 < 100 ? ((done / total) * 100).toFixed(1) : "100"}% completed`;
  return (
    <>
      <section className={styles.card} aria-labelledby="progress-heading">
        <div className={styles.headRow}>
          <h2 id="progress-heading" className={styles.heading}>
            {done} of {batch.total} {batch.total === 1 ? "employee" : "employees"}
          </h2>
          <span className={styles.percent}>{percentLabel}</span>
        </div>
        <div
          role="progressbar"
          className={styles.track}
          aria-label="Employee import progress"
          aria-valuemin={0}
          aria-valuemax={batch.total}
          aria-valuenow={done}
          aria-valuetext={`${batch.created} added, ${batch.failed} failed, ${batch.skipped} skipped`}
        >
          <div className={styles.fill} style={{ width: `${percent}%` }} />
        </div>
        <SummaryBand
          items={[
            { label: "Added", value: batch.created },
            { label: "Skipped", value: batch.skipped },
            { label: "Failed", value: batch.failed },
          ]}
        />
        <div className={styles.footerRow}>
          <p className={styles.safe}>
            <Clock size={16} aria-hidden="true" />
            <span>
              Adding employees will continue even if you leave this page. You can check the progress
              later from Import history.
            </span>
          </p>
          <Link to={EMPLOYEES_PATH} className={styles.goLink}>
            Go to Employees
          </Link>
        </div>
        <p className={styles.sr} aria-live="polite">
          {milestone !== undefined ? `${milestone}% completed` : ""}
        </p>
      </section>

      {recent.length > 0 ? (
        <section className={styles.card} aria-labelledby="recent-heading">
          <h3 id="recent-heading" className={styles.recentHeading}>
            Employees added so far
          </h3>
          <ul className={styles.recentList}>
            {recent.map((row) => (
              <li key={row.rowNumber} className={styles.recentRow}>
                <SeverityMark level="ready" />
                <span className={styles.recentName}>{row.name ?? "Name not available"}</span>
                <span className={styles.recentRowNo}>Row {row.rowNumber}</span>
              </li>
            ))}
          </ul>
          <p className={styles.recentFoot}>
            Showing {recent.length} of {createdRows.length} employees added
          </p>
        </section>
      ) : null}

      <p className={styles.smsNote}>
        <MessageSquare size={16} aria-hidden="true" />
        <span>
          {batch.inviteMode === "now"
            ? "Invitation SMS will be sent after all employees have been added."
            : "Invitations will not be sent now. You can send them later from the Employees page."}
        </span>
      </p>
    </>
  );
}
