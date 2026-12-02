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
  failed: "Not sent – Message could not be sent",
  not_sent: "Not sent",
  not_configured: "Not sent – SMS service is not set up",
  refused_cap: "Not sent – Daily SMS limit reached",
  skipped_active: "Not sent – Employee already has an active account",
  skipped_dev_client: "Not sent – Development build",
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
              ? `${batch.created} ${employees} ${employees === "employee" ? "was" : "were"} added before the import was reversed.`
              : `${batch.created} ${employees} added successfully`}
        </h2>
        {undone || (!interrupted && batch.created === 0) ? null : (
          <p className={styles.lede}>
            {interrupted
              ? `The import stopped. ${batch.created} ${employees} ${employees === "employee" ? "was" : "were"} added. Please correct the remaining details in your original Excel file and upload only those employees again.`
              : "You can find these employees on the Employees page. Their status will be Invited, and employee IDs have been assigned."}
          </p>
        )}
        <SummaryBand
          items={[
            { label: "Added", value: batch.created },
            { label: "Skipped", value: batch.skipped },
            { label: "Failed", value: batch.failed },
          ]}
        />
        {batch.skipped + batch.failed > 0 ? (
          <p className={styles.warnNote}>
            <TriangleAlert size={16} aria-hidden="true" />
            <span>
              {batch.skipped > 0
                ? `${batch.skipped} ${batch.skipped === 1 ? "row had" : "rows had"} errors during checking and ${batch.skipped === 1 ? "was" : "were"} not added.`
                : ""}
              {batch.failed > 0
                ? ` ${batch.failed} ${batch.failed === 1 ? "row could" : "rows could"} not be saved. You can download these rows and try again.`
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
              {downloading ? "Preparing…" : "Download failed employees"}
            </button>
          ) : null}
          <Link to="/admin/company/employees/import" className={styles.ghostLink}>
            Import another file
          </Link>
        </div>
        {failedRows.length > 0 ? (
          <ul className={styles.failed} aria-label="Employees not added">
            {failedRows.map((r) => (
              <li key={r.rowNumber}>
                <span className={styles.failedRow}>
                  Row {r.rowNumber}
                  {r.name ? `, ${r.name}` : ""}
                </span>
                <span className={styles.failedWhy}>{r.issue ?? "Could not add this employee"}</span>
                {r.smsStatus !== null && r.smsStatus !== "sent" ? (
                  <span className={styles.failedWhy}>{SMS_COPY[r.smsStatus]}</span>
                ) : null}
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      <section className={`${styles.card} ${styles.smsCard}`} aria-labelledby="sms-heading">
        <h3 id="sms-heading" className={styles.cardHeading}>
          Invitation SMS
        </h3>
        {batch.inviteMode === "later" ? (
          <p className={styles.lede}>
            No invitations were sent. You can send them later from the Employees page.
          </p>
        ) : (
          <>
            <p className={styles.lede}>
              {batch.created > 0 && sms.failed === 0 && sms.notSent === 0 && sms.skippedDev === 0
                ? `Invitation SMS sent to all ${batch.created} ${batch.created === 1 ? "employee" : "employees"}. `
                : ""}
              You can check each employee&apos;s message status on the Employees page.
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
              {sms.skippedDev > 0 ? (
                <li>
                  <TriangleAlert size={18} className={styles.clock} aria-hidden="true" />
                  <span>{sms.skippedDev} skipped (development build)</span>
                </li>
              ) : null}
            </ul>
          </>
        )}
      </section>
    </>
  );
}
