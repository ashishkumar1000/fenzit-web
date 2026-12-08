import { Lock } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { fmtWhen } from "../../format";
import { fmtMonthHead } from "../../payrollFormat";
import type { PayrollRunView } from "../../payrollRunApi";
import { EmptyState } from "../EmptyState";
import styles from "./RunsHistoryCard.module.css";

function runCells(run: PayrollRunView) {
  return (
    <>
      <td>
        <span className={styles.statusPill} data-status={run.status}>
          <span className={styles.statusDot} aria-hidden="true" />
          {run.status === "completed"
            ? "Completed"
            : run.status === "failed"
              ? "Failed"
              : run.status === "queued"
                ? "Waiting to Start"
                : "In Progress"}
        </span>
      </td>
      <td>{run.summary?.payslips ?? "—"}</td>
      <td className={styles.quietCell}>{fmtWhen(run.startedAt)}</td>
    </>
  );
}

/** The company's run history (the BE answers the newest 50), moved out of
 *  RunsPanel (ledger 1809). */
export function RunsHistoryCard({
  history,
  chosenMonth,
  salaryMonth,
}: {
  history: PayrollRunView[];
  chosenMonth: string;
  salaryMonth: string;
}) {
  const [open, setOpen] = useState<Set<string>>(new Set());
  if (history.length === 0) {
    return (
      <div className={styles.card}>
        <h2 className={styles.panelTitle}>Salary History</h2>
        <p className={styles.panelLede}>See the salary calculations that have been done earlier.</p>
        <EmptyState
          art="setup"
          headingLevel={3}
          title="No salary calculations have been done yet."
          description="Once you calculate salary for a month, the details will appear here."
        />
      </div>
    );
  }
  // The history is newest first, so the first run seen for a month is its
  // latest one — the run the month page shows. One row per month; the
  // month's earlier runs sit behind a toggle and have no link (it would open
  // the same page).
  const byMonth = new Map<string, PayrollRunView[]>();
  for (const run of history) {
    const list = byMonth.get(run.month);
    if (list) list.push(run);
    else byMonth.set(run.month, [run]);
  }
  const toggle = (month: string) =>
    setOpen((cur) => {
      const next = new Set(cur);
      if (!next.delete(month)) next.add(month);
      return next;
    });
  return (
    <div className={styles.card}>
      <h2 className={styles.panelTitle}>Salary History</h2>
      <p className={styles.panelLede}>See the salary calculations that have been done earlier.</p>
      <div className={styles.tableWrap}>
        <table className={styles.historyTable}>
          <thead>
            <tr>
              <th scope="col">Month</th>
              <th scope="col">Status</th>
              <th scope="col">Salary Slips</th>
              <th scope="col">Started On</th>
            </tr>
          </thead>
          <tbody>
            {[...byMonth.entries()].flatMap(([month, runs]) => {
              const [run, ...earlier] = runs;
              const expanded = open.has(month);
              const rows = [
                <tr key={run.id}>
                  <td>
                    {month === chosenMonth ? (
                      <strong>{fmtMonthHead(month)}</strong>
                    ) : month === salaryMonth ? (
                      // The salary month's own row opens the plain Runs page —
                      // `?month=` there would read as a past-month view (D15).
                      <Link to="/admin/company/payroll?tab=runs" className={styles.monthLink}>
                        {fmtMonthHead(month)}
                      </Link>
                    ) : (
                      <Link
                        to={`/admin/company/payroll?tab=runs&month=${month}`}
                        className={styles.monthLink}
                      >
                        {fmtMonthHead(month)}
                      </Link>
                    )}
                    {run.monthLocked ? (
                      <span className={styles.lockChip}>
                        <Lock size={12} aria-hidden="true" />
                        Locked
                      </span>
                    ) : null}
                    {earlier.length > 0 ? (
                      <button
                        type="button"
                        className={styles.toggle}
                        aria-expanded={expanded}
                        aria-label={`${expanded ? "Hide earlier runs" : `Show ${earlier.length} earlier ${earlier.length === 1 ? "run" : "runs"}`} for ${fmtMonthHead(month)}`}
                        onClick={() => toggle(month)}
                      >
                        {expanded
                          ? "Hide earlier runs"
                          : `Show ${earlier.length} earlier ${earlier.length === 1 ? "run" : "runs"}`}
                      </button>
                    ) : null}
                  </td>
                  {runCells(run)}
                </tr>,
              ];
              if (expanded) {
                for (const old of earlier) {
                  rows.push(
                    <tr key={old.id} className={styles.earlierRow}>
                      <td>
                        <span className={styles.earlierNote}>Earlier run</span>
                      </td>
                      {runCells(old)}
                    </tr>,
                  );
                }
              }
              return rows;
            })}
          </tbody>
        </table>
      </div>
      <p className={styles.hint}>Showing the latest 50 salary calculations.</p>
    </div>
  );
}
