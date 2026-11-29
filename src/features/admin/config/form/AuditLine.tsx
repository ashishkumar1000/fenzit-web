import type { LastChange } from "../configApi";
import { timeAgo } from "../playFormat";
import styles from "./AuditLine.module.css";

/** "Last changed by Asha · 2 h ago" from the BE's lastChange. */
export function AuditLine({ change }: { change: LastChange | null }) {
  if (change === null)
    return <span className={styles.line}>Not changed from this console yet</span>;
  return (
    <span className={styles.line}>
      <span className={styles.dot} />
      Last changed by {change.byName ?? "someone outside this console"} ·{" "}
      <time dateTime={change.at} title={new Date(change.at).toLocaleString("en-IN")}>
        {timeAgo(change.at)}
      </time>
    </span>
  );
}
