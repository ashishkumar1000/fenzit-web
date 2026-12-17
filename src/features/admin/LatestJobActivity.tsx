import { Link } from "react-router";
import { payloadText, type NotificationRow } from "./notificationsApi";
import { humanize } from "./status";
import type { Slice } from "./slice";
import { SectionCard } from "./components/SectionCard";
import { fmtWhen } from "./format";
import styles from "./LatestJobActivity.module.css";

/** The alert in one line, as the person involved reads it. A known event
 *  speaks plainly; a new backend event still shows, its type humanised
 *  rather than left as wire noise. */
function line(row: NotificationRow): string {
  const job = payloadText(row, "job_number") ?? "A job";
  const customer = payloadText(row, "customer_name");
  const forWhom = customer !== null ? ` for ${customer}` : "";
  switch (row.eventType) {
    case "job.submitted":
      return `${payloadText(row, "employee_name") ?? "An employee"} submitted ${job}${forWhom}.`;
    case "job.approved":
      return `${job}${forWhom} was approved.`;
    case "job.rejected": {
      const reason = payloadText(row, "reason");
      return `${job}${forWhom} was rejected${reason ? `. Reason: ${reason}` : ""}.`;
    }
    case "job.edited": {
      const fields = row.payload["changed_fields"];
      const names = Array.isArray(fields)
        ? (fields as unknown[]).filter((f): f is string => typeof f === "string").join(", ")
        : "";
      return `${job}${forWhom} was updated${names !== "" ? ` (${names})` : ""}.`;
    }
    case "job.cancelled":
      return `${job}${forWhom} was cancelled.`;
    case "job.assigned":
      return `${job}${forWhom} was assigned to an employee.`;
    default:
      return `${job} — ${humanize(row.eventType.replace(/^job\./, ""))}.`;
  }
}

/** The latest job alerts the signed-in person received — decisions,
 *  submissions, edits — newest first, each opening the job it names. Both
 *  roles get this: the server shows each person only what concerns them. */
export function LatestJobActivity({
  data,
  basePath,
  onRetry,
}: {
  data: Slice<NotificationRow[]>;
  basePath: string;
  onRetry: () => void;
}) {
  return (
    <SectionCard
      title="Latest Job Updates"
      headingLevel={2}
      meta={data.ok && data.data.length > 0 ? `${data.data.length}` : null}
    >
      {!data.ok ? (
        <p className={styles.failed} role="alert">
          We could not load the latest job updates.
          <button type="button" className={styles.retry} onClick={onRetry}>
            Try Again
          </button>
        </p>
      ) : data.data.length === 0 ? (
        <p className={styles.line}>No job updates yet. New updates will appear here.</p>
      ) : (
        <ul className={styles.feed}>
          {data.data.map((row) => (
            <li key={row.id} className={row.readAt === null ? styles.event : styles.eventRead}>
              <span className={styles.eventMain}>
                {row.readAt === null ? <span className={styles.newTag}>New</span> : null}
                {row.jobId !== null ? (
                  <Link to={`${basePath}/${row.jobId}`} className={styles.eventLink}>
                    {line(row)}
                  </Link>
                ) : (
                  <span className={styles.eventText}>{line(row)}</span>
                )}
              </span>
              <span className={styles.when}>{fmtWhen(row.createdAt)}</span>
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  );
}
