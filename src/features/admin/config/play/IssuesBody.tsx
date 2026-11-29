import type { IssueRow } from "../playApi";
import { safePlayLink, timeAgo } from "../playFormat";
import styles from "./IssuesBody.module.css";

/** Top crashes and freezes by users affected (already sorted by the BE). */
export function IssuesBody({ issues }: { issues: IssueRow[] }) {
  if (issues.length === 0) {
    return (
      <p className={styles.clear}>
        <span className={styles.clearDot} />
        No crash or freeze clusters in the last 7 days.
      </p>
    );
  }
  const most = Math.max(...issues.map((i) => i.users), 1);
  return (
    <ol className={styles.list}>
      {issues.map((issue, n) => {
        const link = safePlayLink(issue.link);
        return (
          <li key={`${issue.cause}-${issue.location}-${n}`} className={styles.item}>
            <div className={styles.row}>
              <span className={issue.type === "ANR" ? styles.typeAnr : styles.typeCrash}>
                {issue.type === "ANR" ? "Freeze" : issue.type === "CRASH" ? "Crash" : "Other issue"}
              </span>
              <span className={styles.cause}>{issue.cause ?? "Unknown cause"}</span>
            </div>
            {issue.location ? <code className={styles.location}>{issue.location}</code> : null}
            <div className={styles.bar} aria-hidden="true">
              <span
                className={styles.barFill}
                style={{ width: `${(issue.users / most) * 100}%` }}
              />
            </div>
            <p className={styles.meta}>
              {issue.users.toLocaleString("en-IN")} users · {issue.reports.toLocaleString("en-IN")}{" "}
              reports
              {issue.firstVersionCode
                ? ` · builds ${issue.firstVersionCode}–${issue.lastVersionCode ?? "?"}`
                : ""}
              {issue.lastSeen ? ` · last seen ${timeAgo(issue.lastSeen)}` : ""}
              {link ? (
                <>
                  {" · "}
                  <a className={styles.link} href={link} target="_blank" rel="noopener noreferrer">
                    Open in Play Console
                  </a>
                </>
              ) : null}
            </p>
          </li>
        );
      })}
    </ol>
  );
}
