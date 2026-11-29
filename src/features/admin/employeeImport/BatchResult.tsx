import { useCallback } from "react";
import type { BatchStatusView, BatchRow } from "./employeeImportApi";
import { countSms } from "./smsCounts";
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

/** Result summary: counts, the SMS summary and the failed rows (story 9 scope 3). */
export function BatchResult({ batch }: { batch: BatchStatusView }) {
  const sms = countSms(batch.rows);
  const failedRows = batch.rows.filter((r) => r.status === "failed" || r.status === "skipped");
  const interrupted = batch.status === "interrupted";
  // The heading takes focus once, when the result appears, so a screen reader reads the outcome.
  const focusHeading = useCallback((el: HTMLHeadingElement | null) => el?.focus(), []);
  return (
    <section className={styles.section} aria-labelledby="result-heading">
      <h2 id="result-heading" ref={focusHeading} tabIndex={-1} className={styles.heading}>
        {interrupted ? "The import stopped" : "Import finished"}
      </h2>
      <p className={styles.summary}>
        {batch.created} added · {batch.skipped} skipped · {batch.failed} failed
      </p>
      {interrupted ? (
        <p className={styles.note}>
          The import stopped. {batch.created}{" "}
          {batch.created === 1 ? "employee was" : "employees were"} added. Fix the remaining rows in
          your original file and upload just those.
        </p>
      ) : null}
      {batch.inviteMode === "later" ? (
        <p className={styles.note}>
          Invites were not sent. You can send them later from the Employees page.
        </p>
      ) : (
        <ul className={styles.sms}>
          <li>Sent: {sms.sent}</li>
          <li>Failed: {sms.failed}</li>
          <li>Not sent: {sms.notSent}</li>
        </ul>
      )}
      {failedRows.length > 0 ? (
        <ul className={styles.failed} aria-label="Rows that did not import">
          {failedRows.map((r) => (
            <li key={r.rowNumber}>
              Row {r.rowNumber}
              {r.name ? `, ${r.name}` : ""}: {r.issue ?? "Not imported"}
              {r.smsStatus !== null && r.smsStatus !== "sent" ? ` · ${SMS_COPY[r.smsStatus]}` : ""}
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
