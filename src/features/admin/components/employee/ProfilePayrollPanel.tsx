import { Calendar, FileText, Wallet } from "lucide-react";
import { useId } from "react";
import { Link } from "react-router";
import { LinkButton } from "../../../../components/ui/LinkButton";
import { fmtMoney } from "../../payrollFormat";
import type { PayslipRow } from "../../employeeProfileApi";
import type { Slice } from "../../slice";
import type { SalaryStructureLineView, SalaryStructureView } from "../../payrollViews";
import { salaryChange, structureInForce, totalMonthly } from "../../extrasMath";
import type { ProfileExtras } from "../../employeeProfilePayrollLoader";
import { ProfileExtrasCard } from "./ProfileExtrasCard";
import { DataTable, type TableCell } from "../Table";
import { SectionCard } from "../SectionCard";
import { fmtDay, istFirstOfMonth } from "../../format";
import styles from "./ProfilePayrollPanel.module.css";
import { monthLabel } from "../../leaveDateMath";
import { LoadFailed } from "../LoadFailed";
import { PayslipBreakupCard } from "./PayslipBreakupCard";
import type { PayslipBreakup } from "../../payslipBreakup";

/**
 * The profile's Payroll tab: the person's salary in force (read-only — the
 * editing lives on the payroll page's Structures tab, one editor per rule),
 * their dated salary history, their extra payments for one month (28-16)
 * and their recent payslips. The layout follows the Stitch salary screen:
 * effective-dated card, one row per component, a computed monthly total, and
 * an honest payslip empty state. Compensation letters stay out — there is no
 * API for them yet.
 */

export function ProfilePayrollPanel({
  memberUserId,
  memberName,
  basePath,
  structures,
  payslips,
  extras,
  breakup,
}: {
  memberUserId: string;
  memberName: string;
  basePath: string;
  structures: Slice<SalaryStructureView[]>;
  payslips: Slice<PayslipRow[]>;
  extras: Slice<ProfileExtras>;
  breakup: Slice<PayslipBreakup | null>;
}) {
  const historyId = useId();
  const revisions = structures.ok ? structures.data : [];
  // The run reads the revision in force from the month's first day, not from
  // today: a raise dated next month must not read as the salary being paid
  // now, and the salary it replaces must not vanish from the profile.
  const anchor = istFirstOfMonth();
  const history = [...revisions].sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom));
  const inForce = structureInForce(history, anchor);
  // With nothing in force yet, the card shows the first revision that will
  // be paid — never the farthest-future one.
  const upcoming = history[0] ?? null;
  const shown = inForce ?? upcoming;
  const total = shown === null ? null : totalMonthly(shown.lines);
  return (
    <div className={styles.stack}>
      <SectionCard
        title="Salary structure"
        subtitle="Gross salary components and allowances."
        meta={
          <span className={styles.metaGroup}>
            {shown ? (
              <span className={styles.metaPill}>
                <Calendar className={styles.metaIcon} aria-hidden="true" />
                {inForce === null ? "Starts on" : "Effective from"} {fmtDay(shown.effectiveFrom)}
              </span>
            ) : null}
            {shown ? (
              <LinkButton
                to={`/admin/company/payroll?tab=structures&employee=${encodeURIComponent(memberUserId)}`}
                variant="secondary"
                className={styles.manageLink}
              >
                Manage salary
              </LinkButton>
            ) : null}
          </span>
        }
      >
        {!structures.ok ? (
          <LoadFailed>The salary structure could not load.</LoadFailed>
        ) : shown === null ? (
          <div className={styles.emptyBlock}>
            <span className={styles.emptyIcon} aria-hidden="true">
              <Wallet size={28} />
            </span>
            <p className={styles.emptyLead}>No salary structure yet</p>
            <p className={styles.empty}>
              Add one to include this employee in the monthly salary runs.
            </p>
            <LinkButton
              to={`/admin/company/payroll?tab=structures&employee=${encodeURIComponent(memberUserId)}`}
              variant="primary"
            >
              Manage salary
            </LinkButton>
          </div>
        ) : (
          <>
            {inForce === null ? (
              <p className={styles.notice}>
                No salary is in force yet. This salary starts on {fmtDay(shown.effectiveFrom)};
                nothing is paid before then.
              </p>
            ) : null}
            <dl className={styles.lines}>
              {shown.lines.map((line) => (
                <div key={line.componentId} className={styles.lineRow}>
                  <dt className={styles.lineName}>{line.componentName}</dt>
                  <dd className={styles.lineAmount}>
                    <span className={styles.amount}>{lineAmount(line)}</span>
                    {/* A line with no usable amount must not read "— per
                        month" — the unit belongs to a number. */}
                    {lineAmount(line) === "—" ? null : (
                      <span className={styles.perMonth}>per month</span>
                    )}
                  </dd>
                </div>
              ))}
            </dl>
            {total !== null ? (
              <div className={styles.totalRow}>
                <div>
                  <p className={styles.totalLabel}>Total Monthly Gross</p>
                  <p className={styles.totalNote}>
                    Excludes mandatory employer PF and gratuity contributions.
                  </p>
                </div>
                <div className={styles.totalAmountBlock}>
                  <span className={styles.totalAmount}>{fmtMoney(String(total))}</span>
                  <span className={styles.totalAnnual}>Annual: {fmtMoney(String(total * 12))}</span>
                </div>
              </div>
            ) : null}
            {history.length > 1 ? (
              <section className={styles.history} aria-labelledby={historyId}>
                <h3 id={historyId} className={styles.historyTitle}>
                  Salary history
                </h3>
                <ul className={styles.historyList}>
                  {[...history].reverse().map((revision, index) => {
                    const state =
                      revision === inForce
                        ? "Current"
                        : revision.effectiveFrom > anchor
                          ? "Scheduled"
                          : "Past";
                    const previous = history[history.length - 2 - index] ?? null;
                    return (
                      <li key={revision.effectiveFrom} className={styles.historyRow}>
                        <span className={styles.historyWhen}>
                          <strong className={styles.historyDate}>
                            {fmtDay(revision.effectiveFrom)}
                          </strong>
                          <span className={styles.historyTag} data-state={state.toLowerCase()}>
                            {state}
                          </span>
                        </span>
                        <span className={styles.historyFigures}>
                          <span className={styles.historyAmount}>{grossText(revision.lines)}</span>
                          <span className={styles.historyDelta}>
                            {changeText(revision.lines, previous)}
                          </span>
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ) : null}
          </>
        )}
      </SectionCard>
      <ProfileExtrasCard
        extras={extras}
        memberName={memberName}
        memberUserId={memberUserId}
        basePath={basePath}
      />
      <SectionCard title="Payslips" subtitle="Monthly payslips for this employee.">
        {!payslips.ok ? (
          <LoadFailed>The payslips could not load.</LoadFailed>
        ) : payslips.data.length === 0 ? (
          <div className={styles.emptyBlock}>
            <span className={styles.emptyIcon} aria-hidden="true">
              <FileText size={28} />
            </span>
            <p className={styles.emptyLead}>No payslips generated yet</p>
            <p className={styles.empty}>
              Once this business runs payroll for this employee, monthly payslips will appear here.
            </p>
          </div>
        ) : (
          <DataTable
            columns={["Month", "Slip", "Paid days", "Gross", "Net"]}
            rows={payslipRows(payslips.data, basePath)}
            empty="No payslips yet."
          />
        )}
      </SectionCard>
      <PayslipBreakupCard breakup={breakup} />
    </div>
  );
}

function lineAmount(line: SalaryStructureLineView): string {
  if (line.amount !== null && line.amount !== undefined) return fmtMoney(line.amount);
  if (line.computedAmount !== undefined) return fmtMoney(line.computedAmount);
  return "—";
}

/** A revision's monthly gross as money, or "—" when its lines no longer add up. */
function grossText(lines: SalaryStructureLineView[]): string {
  const total = totalMonthly(lines);
  return total === null ? "—" : fmtMoney(String(total));
}

/** The change against the revision before it: signed money and percent, or
 *  "First salary" when there is nothing to compare with. */
function changeText(
  lines: SalaryStructureLineView[],
  previous: SalaryStructureView | null,
): string {
  if (previous === null) return "First salary";
  const change = salaryChange(totalMonthly(lines), totalMonthly(previous.lines));
  if (change === null) return "—";
  if (change.amount === 0) return "No change";
  const sign = change.amount > 0 ? "+" : "−";
  const amount = `${sign}${fmtMoney(String(Math.abs(change.amount)))}`;
  return change.percent === null ? amount : `${amount} (${sign}${Math.abs(change.percent)}%)`;
}

/** "2026-11" reads "November 2026"; anything else is shown as the server sent it. */
function salaryPeriodLabel(period: string): string {
  return /^\d{4}-\d{2}$/.test(period) ? monthLabel(period) : period;
}

function payslipRows(rows: PayslipRow[], basePath: string): TableCell[][] {
  return rows.map((row) => [
    /^\d{4}-\d{2}$/.test(row.month)
      ? {
          text: salaryPeriodLabel(row.month),
          node: (
            <Link to={`${basePath}?tab=payroll&month=${row.month}`} className={styles.monthLink}>
              {salaryPeriodLabel(row.month)}
            </Link>
          ),
        }
      : { text: row.month },
    { text: row.slipNumber, quiet: true },
    {
      text: row.payableDays > 0 ? `${row.paidDays} of ${row.payableDays}` : String(row.paidDays),
      quiet: true,
    },
    { text: fmtMoney(String(row.grossEarnings)) },
    { text: fmtMoney(String(row.netWages)) },
  ]);
}
