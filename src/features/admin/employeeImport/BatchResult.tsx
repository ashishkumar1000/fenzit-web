import { useCallback } from "react";
import { Link } from "react-router";
import { Clock, TriangleAlert } from "lucide-react";
import type { BatchStatusView, BatchRow } from "./employeeImportApi";
import { EMPLOYEES_PATH } from "./employeeTabs";
import { countSms } from "./smsCounts";
import { SeverityMark } from "./SeverityMark";
import { SummaryBand } from "./SummaryBand";
import styles from "./BatchResult.module.css";

const SMS_COPY: Record<NonNullable<BatchRow["smsStatus"]>, string> = {
  pending: "Waiting to send",
  sent: "Sent",
  failed: "Not sent (SMS failed)",
  not_sent: "Not sent",
  not_configured: "Not sent (SMS is not set up)",
  refused_cap: "Not sent (daily limit reached)",
  skipped_active: "Not sent (already active)",
};

type Props = {
  batch: BatchStatusView;
  onDownloadFailedRows: () => void;
  downloading: boolean;
};

/** Result: one number, the honest split, the SMS outcome and what to do next (story 9 scope 3). */
export function BatchResult({ batch, onDownloadFailedRows, downloading }: Props) {
  const sms = countSms(batch.rows);
  const failedRows = batch.rows.filter((r) => r.status === "failed" || r.status === "skipped");
  const interrupted = batch.status === "interrupted";
  // The heading takes focus once, when the result appears, so a screen reader reads the outcome.
  const focusHeading = useCallback((el: HTMLHeadingElement | null) => el?.focus(), []);
  const employees = batch.created === 1 ? "employee" : "employees";
  const hasDownload = batch.failed + batch.skipped > 0;
  const undone = batch.status === "undone";
  return (
    <>
      <section className={styles.card} aria-labelledby="result-heading">
        <h2 id="result-heading" ref={focusHeading} tabIndex={-1} className={styles.headline}>
          {interrupted
            ? "The import stopped"
            : undone
              ? `${batch.created} ${employees} ${employees === "employee" ? "was" : "were"} added`
              : `${batch.created} ${employees} added`}
        </h2>
        {undone ? null : (
          <p className={styles.lede}>
            {interrupted
              ? `The import stopped. ${batch.created} ${employees === "employee" ? "was" : "were"} added. Fix the remaining rows in your original file and upload just those.`
              : "They are in the Employees list as Invited."}
          </p>
        )}
        <SummaryBand
          items={[
            { label: "added", value: batch.created },
            { label: "skipped", value: batch.skipped },
            { label: "failed", value: batch.failed },
          ]}
        />
        {batch.skipped + batch.failed > 0 ? (
          <p className={styles.warnNote}>
            <TriangleAlert size={16} aria-hidden="true" />
            <span>
              {batch.skipped > 0
                ? `${batch.skipped} ${batch.skipped === 1 ? "row had" : "rows had"} errors while you were checking and ${batch.skipped === 1 ? "was" : "were"} not imported.`
                : ""}
              {batch.failed > 0
                ? ` ${batch.failed} ${batch.failed === 1 ? "row failed" : "rows failed"} while saving and can be downloaded.`
                : ""}
            </span>
          </p>
        ) : null}
        <div className={styles.actions}>
          {batch.created > 0 && !undone ? (
            <Link to={EMPLOYEES_PATH} className={styles.primaryLink}>
              View {batch.created} {employees}
            </Link>
          ) : null}
          {hasDownload ? (
            <button
              type="button"
              className={styles.secondary}
              onClick={onDownloadFailedRows}
              disabled={downloading}
            >
              {downloading ? "Preparing…" : "Download failed rows (.xlsx)"}
            </button>
          ) : null}
          <Link to="/admin/company/employees/import" className={styles.ghostLink}>
            Import another file
          </Link>
        </div>
        {failedRows.length > 0 ? (
          <ul className={styles.failed} aria-label="Rows that did not import">
            {failedRows.map((r) => (
              <li key={r.rowNumber}>
                <span className={styles.failedRow}>
                  Row {r.rowNumber}
                  {r.name ? `, ${r.name}` : ""}
                </span>
                <span className={styles.failedWhy}>{r.issue ?? "Not imported"}</span>
                {r.smsStatus !== null && r.smsStatus !== "sent" ? (
                  <span className={styles.failedWhy}>{SMS_COPY[r.smsStatus]}</span>
                ) : null}
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      <section className={styles.card} aria-labelledby="sms-heading">
        <h3 id="sms-heading" className={styles.cardHeading}>
          Invite SMS
        </h3>
        {batch.inviteMode === "later" ? (
          <p className={styles.lede}>
            Invites were not sent. Send them from the Employees list when you are ready.
          </p>
        ) : (
          <>
            <p className={styles.lede}>
              Each employee&apos;s status is on their row in the Employees list.
            </p>
            <ul className={styles.smsList}>
              <li>
                <SeverityMark level="ready" />
                <span>{sms.sent} sent</span>
              </li>
              <li>
                <SeverityMark level="warning" />
                <span>{sms.failed} not delivered</span>
              </li>
              <li>
                <Clock size={18} className={styles.clock} aria-hidden="true" />
                <span>{sms.notSent} waiting</span>
              </li>
            </ul>
          </>
        )}
      </section>
    </>
  );
}
