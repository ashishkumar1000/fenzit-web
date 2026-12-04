import { Link } from "react-router";
import { fmtMoney } from "../../payrollFormat";
import type { PayrollRunView, RunSkip } from "../../payrollRunApi";
import styles from "./RunsSummaryCard.module.css";

/** Why the run left an employee out (the BE's skip reason codes). Shared
 *  with the History tab's skipped-extra line. */
export const SKIP_LABELS: Record<string, string> = {
  missing_join_date: "Joining Date Missing",
  not_configured: "Salary Structure Missing",
  empty_window: "No Salary Due",
  never_enrolled: "PF / Other Benefit Not Added",
};

/** What to do about an extra payment the run skipped (28-15). A skip the
 *  admin can fix (joining date, enrolment, structure) is fixed and run
 *  again; an employee who is gone (no skip row: inactive or left) has the
 *  payment cancelled before the month can lock. */
function orphanAdvice(skip: RunSkip | undefined): string {
  if (skip !== undefined && skip.reason !== "empty_window") {
    const why = SKIP_LABELS[skip.reason] ?? skip.reason;
    return `The salary run skipped this employee (${why}). Fix their record and run again, or cancel this extra payment.`;
  }
  return "The salary run skipped this employee. Cancel this extra payment before locking the month.";
}

/** The summary exactly as the BE built it — every number on the page comes
 *  from here, nothing is recomputed. */
export function RunsSummaryCard({ run }: { run: PayrollRunView }) {
  const summary = run.summary;
  if (summary === null) return null;
  if (summary.status === "no_employees") {
    return (
      <div className={styles.card}>
        <h2 className={styles.panelTitle}>Salary Calculation Summary</h2>
        <p className={styles.empty} role="status">
          No employees were included in this month's salary calculation.
          <br />
          To include an employee, make sure their joining date and salary structure have been added.
        </p>
      </div>
    );
  }
  return (
    <div className={styles.card}>
      <h2 className={styles.panelTitle}>Salary Calculation Summary</h2>
      <dl className={styles.policyFacts}>
        <div>
          <dt>Total Employees</dt>
          <dd>{summary.employees}</dd>
        </div>
        <div>
          <dt>Salary Slips Created</dt>
          <dd>{summary.payslips}</dd>
        </div>
        <div>
          <dt>Pending Amounts to Recover</dt>
          <dd>
            {fmtMoney(summary.recovery.outstandingBefore)} →{" "}
            {fmtMoney(summary.recovery.outstandingAfter)}
          </dd>
        </div>
        <div>
          <dt>New Amounts to Recover This Month</dt>
          <dd>{fmtMoney(summary.recovery.raisedThisRun)}</dd>
        </div>
        <div>
          <dt>Extra Salary Payments</dt>
          <dd>
            {summary.offCycle.applied} included in salary slips
            {summary.offCycle.orphaned.length > 0
              ? `, ${summary.offCycle.orphaned.length} not included (see below)`
              : ""}
          </dd>
        </div>
      </dl>
      {summary.skips.length > 0 ? (
        <div className={styles.listBlock}>
          <h3 className={styles.listTitle}>Employees Not Included</h3>
          <ul className={styles.lineItems}>
            {summary.skips.map((skip) => (
              <li key={`${skip.employee}-${skip.reason}`} className={styles.lineItem}>
                <span className={styles.skipPill}>{SKIP_LABELS[skip.reason] ?? skip.reason}</span>
                <strong className={styles.itemName}>{skip.employee}</strong>
                <span className={styles.itemDetail}>{skip.detail}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {summary.warnings.length > 0 ? (
        <div className={styles.listBlock}>
          <h3 className={styles.listTitle}>Important Messages</h3>
          <ul className={styles.lineItems}>
            {summary.warnings.map((warning) => (
              <li key={warning} className={styles.lineItem}>
                <span className={styles.itemDetail}>{warning}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {summary.offCycle.orphaned.length > 0 ? (
        <div className={styles.listBlock}>
          <h3 className={styles.listTitle}>Extra Payments Not Included</h3>
          <ul className={styles.lineItems}>
            {summary.offCycle.orphaned.map((orphan) => (
              <li key={`${orphan.employee}-${orphan.label}`} className={styles.lineItem}>
                <strong className={styles.itemName}>{orphan.employee}</strong>
                <span className={styles.itemDetail}>
                  "{orphan.label}" – {fmtMoney(String(orphan.amount))}.{" "}
                  {orphanAdvice(summary.skips.find((skip) => skip.employee === orphan.employee))}{" "}
                  <Link to="/admin/company/payroll?tab=extras" className={styles.link}>
                    Open Extra Payments
                  </Link>
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
