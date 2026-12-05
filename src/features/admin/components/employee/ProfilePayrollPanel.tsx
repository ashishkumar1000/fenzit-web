import { Calendar, FileText, Wallet } from "lucide-react";
import { Link } from "react-router";
import { LinkButton } from "../../../../components/ui/LinkButton";
import { fmtMoney } from "../../payrollFormat";
import type { PayslipRow } from "../../employeeProfileApi";
import type { Slice } from "../../slice";
import type { SalaryStructureLineView, SalaryStructureView } from "../../payrollViews";
import { totalMonthly } from "../../extrasMath";
import type { ProfileExtras } from "../../employeeProfilePayrollLoader";
import { ProfileExtrasCard } from "./ProfileExtrasCard";
import { DataTable, type TableCell } from "../Table";
import { SectionCard } from "../SectionCard";
import { fmtDay } from "../../format";
import styles from "./ProfilePayrollPanel.module.css";
import { monthLabel } from "../../leaveDateMath";
import { LoadFailed } from "../LoadFailed";
import { PayslipBreakupCard } from "./PayslipBreakupCard";
import type { PayslipBreakup } from "../../payslipBreakup";

/**
 * The profile's Payroll tab: the person's salary structure (read-only — the
 * editing lives on the payroll page's Structures tab, one editor per rule)
 * their extra payments for one month (28-16) and their recent payslips. The layout follows the Stitch salary screen:
 * effective-dated card, one row per component, a computed monthly total, and
 * an honest payslip empty state. Editing, compensation letters and revision
 * history stay out — the profile has no API for the latter two.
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
  const latest =
    structures.ok && structures.data.length > 0
      ? structures.data[structures.data.length - 1]
      : null;
  const total = latest === null ? null : totalMonthly(latest.lines);
  return (
    <div className={styles.stack}>
      <SectionCard
        title="Salary structure"
        subtitle="Gross salary components and allowances."
        meta={
          <span className={styles.metaGroup}>
            {latest ? (
              <span className={styles.metaPill}>
                <Calendar className={styles.metaIcon} aria-hidden="true" />
                Effective from {fmtDay(latest.effectiveFrom)}
              </span>
            ) : null}
            {latest ? (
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
        ) : latest === null ? (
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
            <dl className={styles.lines}>
              {latest.lines.map((line) => (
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
