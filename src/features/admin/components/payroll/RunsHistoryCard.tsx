import { Link } from "react-router";
import { fmtWhen } from "../../format";
import { fmtMonthHead } from "../../payrollFormat";
import type { PayrollRunView } from "../../payrollRunApi";
import styles from "./RunsHistoryCard.module.css";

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
  if (history.length === 0) {
    return (
      <div className={styles.card}>
        <h2 className={styles.panelTitle}>Salary History</h2>
        <p className={styles.panelLede}>See the salary calculations that have been done earlier.</p>
        <p className={styles.empty}>
          No salary calculations have been done yet.
          <br />
          Once you calculate salary for a month, the details will appear here.
        </p>
      </div>
    );
  }
  return (
    <div className={styles.card}>
      <h2 className={styles.panelTitle}>Salary History</h2>
      <p className={styles.panelLede}>See the salary calculations that have been done earlier.</p>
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
          {history.map((run) => (
            <tr key={run.id}>
              <td>
                {run.month === chosenMonth ? (
                  <strong>{fmtMonthHead(run.month)}</strong>
                ) : run.month === salaryMonth ? (
                  // The salary month's own row opens the plain Runs page —
                  // `?month=` there would read as a past-month view (D15).
                  <Link to="/admin/company/payroll?tab=runs" className={styles.monthLink}>
                    {fmtMonthHead(run.month)}
                  </Link>
                ) : (
                  <Link
                    to={`/admin/company/payroll?tab=runs&month=${run.month}`}
                    className={styles.monthLink}
                  >
                    {fmtMonthHead(run.month)}
                  </Link>
                )}
              </td>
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
            </tr>
          ))}
        </tbody>
      </table>
      <p className={styles.hint}>Showing the latest 50 salary calculations.</p>
    </div>
  );
}
