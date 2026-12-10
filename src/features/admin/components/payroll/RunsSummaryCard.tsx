import { useId } from "react";
import { Link } from "react-router";
import { ArrowRight, Info } from "lucide-react";
import { fmtMoney } from "../../payrollFormat";
import { MetricArt } from "./MetricArt";
import { RunsMessagesCard } from "./RunsMessagesCard";
import { RunsSkippedCard } from "./RunsSkippedCard";
import type { MemberRow } from "../../companyApi";
import type { PayrollRunView, RunSkip, RunSummary } from "../../payrollRunApi";
import styles from "./RunsSummaryCard.module.css";

/** Why the run left an employee out (the BE's skip reason codes). Shared
 *  with the History tab's skipped-extra line. */
export const SKIP_LABELS: Record<string, string> = {
  missing_join_date: "No joining date",
  not_configured: "No salary structure",
  empty_window: "No salary due",
  never_enrolled: "Attendance not enrolled",
};

/** What to do about an extra payment the run skipped (28-15): a skip the
 *  admin can fix is fixed and run again; anything else is cancelled before
 *  the month can lock. */
function orphanAdvice(skip: RunSkip | undefined): string {
  if (skip !== undefined && skip.reason !== "empty_window") {
    const why = SKIP_LABELS[skip.reason] ?? skip.reason;
    return `The calculation left out this employee (${why}). Fix their record and calculate again, or cancel this extra payment.`;
  }
  return `The calculation left out this employee. Cancel this extra payment before locking the month.`;
}

/**
 * The five headline numbers, as the merged month card shows them. Every
 * number comes from the BE's summary — nothing is recomputed.
 */
export function RunsMetrics({ summary }: { summary: RunSummary }) {
  if (summary.status === "no_employees") {
    return (
      <p className={styles.empty} role="status">
        This month&rsquo;s calculation found no employees.
        <br />
        To pay an employee, add their joining date and salary structure.
      </p>
    );
  }
  return (
    <dl className={styles.metrics}>
      <div className={styles.metric} data-kind="count">
        <MetricArt kind="employees" />
        <dt>Employees</dt>
        <dd>{summary.employees}</dd>
      </div>
      <div className={styles.metric} data-kind="count">
        <MetricArt kind="slips" />
        <dt>Payslips created</dt>
        <dd>{summary.payslips}</dd>
      </div>
      <div className={styles.metric} data-kind="recovery">
        <MetricArt kind="recovery" />
        <dt>Amounts to recover</dt>
        <dd className={styles.metricFlow}>
          <span>{fmtMoney(summary.recovery.outstandingBefore)}</span>
          <ArrowRight size={16} aria-hidden="true" />
          <span>{fmtMoney(summary.recovery.outstandingAfter)}</span>
        </dd>
      </div>
      <div className={styles.metric} data-kind="money">
        <MetricArt kind="raised" />
        <dt>New recoveries this month</dt>
        <dd>{fmtMoney(summary.recovery.raisedThisRun)}</dd>
      </div>
      <div className={styles.metric} data-kind="money">
        <MetricArt kind="extras" />
        <dt>Extra salary payments</dt>
        <dd className={styles.metricNote}>
          <span className={styles.metricCount}>{summary.offCycle.applied}</span> in payslips
          {summary.offCycle.orphaned.length > 0
            ? `, ${summary.offCycle.orphaned.length} left out (see below)`
            : ""}
        </dd>
      </div>
    </dl>
  );
}

/**
 * What the run left behind, below the month card: the employees it skipped
 * (grouped by reason, the fixable one lifted into a highlighted card) and the
 * run's messages. The members list is used only to turn a skip's stable
 * employee id into a link to the record that fixes it.
 */
export function RunsFindings({
  run,
  members,
  locked = false,
  readOnly = false,
  isOwner,
}: {
  run: PayrollRunView;
  members: MemberRow[];
  /** The month is locked: the record fixes stay visible, but their “run
   *  again” promise no longer holds, so no action is offered. */
  locked?: boolean;
  /** A past month opened read-only: the record fix is not the job here. */
  readOnly?: boolean;
  /** Employment is owner-only; the joining date is saved from the dialog. */
  isOwner: boolean;
}) {
  // A hard-coded id would be duplicated the moment two runs are on screen.
  const extrasLabelId = useId();
  const summary = run.summary;
  if (summary === null || summary.status === "no_employees") return null;
  return (
    <>
      <RunsSkippedCard
        run={run}
        members={members}
        locked={locked}
        readOnly={readOnly}
        isOwner={isOwner}
      />

      <RunsMessagesCard warnings={summary.warnings} members={members} />

      {summary.offCycle.orphaned.length > 0 ? (
        <section className={styles.section} aria-labelledby={extrasLabelId}>
          <div className={styles.sectionHead}>
            <h3 className={styles.sectionTitle} id={extrasLabelId}>
              Extra payments left out
            </h3>
            <span className={styles.count}>{summary.offCycle.orphaned.length}</span>
          </div>
          <ul className={styles.messages}>
            {summary.offCycle.orphaned.map((orphan) => (
              <li key={`${orphan.employee}-${orphan.label}`} className={styles.messageRow}>
                <span className={styles.messageIcon} aria-hidden="true">
                  <Info size={16} />
                </span>
                <p className={styles.itemDetail}>
                  <strong className={styles.itemName}>{orphan.employee}</strong> &ldquo;
                  {orphan.label}&rdquo; – {fmtMoney(String(orphan.amount))}.{" "}
                  {orphanAdvice(summary.skips.find((skip) => skip.employee === orphan.employee))}{" "}
                  <Link to="/admin/company/payroll?tab=extras" className={styles.link}>
                    Open extra payments
                  </Link>
                </p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}
