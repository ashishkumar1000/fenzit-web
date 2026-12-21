import { useState } from "react";
import { reportTypeLabel, type ReportHistoryRow, type ReportTypeChoice } from "./jobExportApi";
import { StatusBadge } from "./components/Badge";
import { FailedSplit } from "./components/FailedSplit";
import { fmtDay, fmtWhen } from "./format";
import type { Slice } from "./slice";
import { messageForErrorCode } from "../../utils/errorMessages";
import styles from "./ReportHistoryList.module.css";

/** "16 Oct 2026 – 14 Nov 2026" — the report's window, as the owner reads it. */
function rangeLabel(row: ReportHistoryRow): string {
  if (row.range.startDate === null || row.range.endDate === null) return "—";
  return `${fmtDay(row.range.startDate)} – ${fmtDay(row.range.endDate)}`;
}

function rangeAriaLabel(row: ReportHistoryRow): string {
  if (row.range.startDate === null || row.range.endDate === null) return "undated";
  return rangeLabel(row);
}

function countLabel(count: number, singular: string, plural: string): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

/** CAP-4: attendance history states the offices × employees scope; the job
 *  report states its employee scope. */
function scopeLabel(row: ReportHistoryRow, reportType: ReportTypeChoice): string {
  const employees =
    row.technicianCount === null
      ? "All employees"
      : countLabel(row.technicianCount, "Employee", "Employees");
  if (reportType !== "attendance_report") return employees;
  const officeCount = row.officeCount ?? null;
  const offices =
    officeCount === null ? "All offices" : countLabel(officeCount, "Office", "Offices");
  return `${offices} · ${employees}`;
}

/** The chosen type's past generations, newest first: window, scope, outcome
 *  and its own actions — Download on a ready row, Try again on a failed one
 *  (the same row regenerates in place). Presentational: the parent owns the
 *  busy flags and the handlers. */
export function ReportHistoryList({
  history,
  reportType,
  busyId,
  busyKind,
  actionsDisabled = false,
  error,
  onDownload,
  onRetry,
  onRetryHistory,
}: {
  history: Slice<ReportHistoryRow[]>;
  reportType: ReportTypeChoice;
  busyId: string | null;
  busyKind: "download" | "retry" | null;
  /** True while the card's own generate flow is working — row actions stay
   *  disabled so two report operations cannot overlap. */
  actionsDisabled?: boolean;
  /** The parent's per-row action error (download or retry). */
  error: string | null;
  onDownload: (row: ReportHistoryRow) => void;
  onRetry: (row: ReportHistoryRow) => void;
  onRetryHistory: () => void;
}) {
  const rows = history.ok ? history.data.filter((row) => row.reportType === reportType) : [];
  const label = reportTypeLabel(reportType);
  // The history read is a route revalidation, so its busy cue cannot ride the
  // row flags above (those cover a row's download or retry). The list tracks
  // its own click and clears it when the next slice lands — the documented
  // "adjust state when a prop changes" pattern, not an effect.
  const [shownHistory, setShownHistory] = useState(history);
  const [retryingHistory, setRetryingHistory] = useState(false);
  if (shownHistory !== history) {
    setShownHistory(history);
    setRetryingHistory(false);
  }

  return (
    <div>
      <div className={styles.head}>
        <h3 className={styles.title}>Previous {label} Reports</h3>
        {history.ok && rows.length > 0 ? <span className={styles.count}>{rows.length}</span> : null}
      </div>
      {!history.ok ? (
        <FailedSplit compact>
          <p className={styles.hint} role="alert" aria-busy={retryingHistory || undefined}>
            We could not load your report history.
            <button
              type="button"
              className={styles.retry}
              onClick={() => {
                setRetryingHistory(true);
                onRetryHistory();
              }}
              disabled={retryingHistory}
              aria-busy={retryingHistory || undefined}
            >
              {retryingHistory ? "Trying…" : "Try Again"}
            </button>
          </p>
        </FailedSplit>
      ) : rows.length === 0 ? (
        <p className={styles.hint}>
          No reports created yet. Reports you download will appear here so you can download them
          again later.
        </p>
      ) : (
        <ul className={styles.list}>
          {rows.map((row) => (
            <li key={row.id} className={styles.row}>
              <div className={styles.main}>
                <span className={styles.range}>{rangeLabel(row)}</span>
                <span className={styles.meta}>
                  {scopeLabel(row, reportType)}
                  {" · "}
                  {`Created: ${fmtWhen(row.createdAt)}`}
                </span>
                {row.status === "failed" ? (
                  <span className={styles.reason}>
                    {messageForErrorCode(row.errorCode) ??
                      "We could not create the report. Please try again."}
                  </span>
                ) : null}
              </div>
              <div className={styles.side}>
                <StatusBadge status={row.status} />
                {row.status === "ready" ? (
                  <button
                    type="button"
                    className={styles.action}
                    onClick={() => onDownload(row)}
                    disabled={busyId !== null || actionsDisabled}
                    aria-busy={busyId === row.id ? true : undefined}
                    aria-label={`Download the ${rangeAriaLabel(row)} ${label} report`}
                  >
                    {busyId === row.id ? "Preparing…" : "Download"}
                  </button>
                ) : row.status === "failed" ? (
                  <button
                    type="button"
                    className={styles.action}
                    onClick={() => onRetry(row)}
                    disabled={busyId !== null || actionsDisabled}
                    aria-busy={busyId === row.id && busyKind === "retry" ? true : undefined}
                    aria-label={`Retry the ${rangeAriaLabel(row)} ${label} report`}
                  >
                    {busyId === row.id && busyKind === "retry" ? "Trying Again…" : "Try Again"}
                  </button>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}
      {error !== null ? (
        <p className={styles.alert} role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
