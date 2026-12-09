import { Link } from "react-router";
import type { SalaryRevisionReportView } from "../../payrollViews";
import { fmtDay } from "../../format";
import { fmtMoney, fmtMonthHead } from "../../payrollFormat";
import { salaryChange } from "../../extrasMath";
import type { Slice } from "../../slice";
import { DataTable, type TableCell } from "../Table";
import { EmptyState } from "../EmptyState";
import { LoadFailed } from "../LoadFailed";
import { ExtrasMonthNav } from "./ExtrasMonthNav";
import styles from "./RevisionsPanel.module.css";

/**
 * The company-wide Salary Revisions report: every dated revision that starts
 * in a chosen month, what it pays, and what it replaces. The month comes from
 * the BE (the company's own month), never from the browser clock. Each person
 * links to their revision list on the Structures tab, at the revision this
 * row names.
 */

const BASE = "/admin/company/payroll";

export function RevisionsPanel({
  month,
  salaryMonth,
  report,
}: {
  month: string;
  salaryMonth: string;
  report: Slice<SalaryRevisionReportView>;
}) {
  const rows: TableCell[][] = report.ok
    ? report.data.rows.map((row) => [
        {
          text: row.employeeName,
          node: (
            <Link
              to={`${BASE}?tab=structures&employee=${encodeURIComponent(row.userId)}&revision=${encodeURIComponent(row.effectiveFrom)}`}
              className={styles.person}
            >
              {row.employeeName.trim() === "" ? "Unknown employee" : row.employeeName}
              {row.employeeCode === null ? null : (
                <span className={styles.code}>{row.employeeCode}</span>
              )}
            </Link>
          ),
        },
        { text: fmtDay(row.effectiveFrom), quiet: true },
        row.monthlyGross === null
          ? {
              text: "—",
              node: (
                <span className={styles.unknown}>
                  —<span className={styles.note}>Does not add up. Open it to fix it.</span>
                </span>
              ),
            }
          : { text: fmtMoney(row.monthlyGross) },
        changeCell(row),
      ])
    : [];

  return (
    <div className={styles.card}>
      <div className={styles.head}>
        <div className={styles.headText}>
          <h2 className={styles.title}>Salary revisions</h2>
          <p className={styles.lede}>
            See every salary change that starts in a month, the pay it brings, and the pay it
            replaces.
          </p>
        </div>
        <div className={styles.navSlot}>
          <ExtrasMonthNav
            month={month}
            salaryMonth={salaryMonth}
            hrefFor={(next) => `${BASE}?tab=revisions&month=${next}`}
          />
        </div>
      </div>
      {!report.ok ? (
        <LoadFailed>We could not load the salary revisions.</LoadFailed>
      ) : report.data.rows.length === 0 ? (
        <EmptyState
          art="setup"
          headingLevel={3}
          title={`No salary revision starts in ${fmtMonthHead(month)}.`}
          description="Add one from Salary Structure, or choose another month to see the change."
        />
      ) : (
        <>
          <DataTable columns={["Employee", "Starts from", "Monthly gross", "Change"]} rows={rows} />
          <p className={styles.hint}>
            A revision dated after the 1st is first paid from the next month's salary run.
          </p>
        </>
      )}
    </div>
  );
}

/** The change cell: the signed difference against the revision this one
 *  replaces, with that earlier gross underneath. A first salary says so
 *  instead of comparing against nothing. */
function changeCell(row: SalaryRevisionReportView["rows"][number]): TableCell {
  if (row.previousFrom === null) {
    return {
      text: "First salary",
      node: <span className={styles.first}>First salary</span>,
    };
  }
  if (row.monthlyGross === null || row.previousGross === null) {
    return { text: "—", quiet: true };
  }
  const change = salaryChange(Number(row.monthlyGross), Number(row.previousGross));
  if (change === null) return { text: "—", quiet: true };
  if (change.amount === 0) {
    return {
      text: "No change",
      node: (
        <span className={styles.change}>
          <span className={styles.same}>No change</span>
          <span className={styles.previous}>was {fmtMoney(row.previousGross)}</span>
        </span>
      ),
    };
  }
  const sign = change.amount > 0 ? "+" : "−";
  return {
    text: `${sign}${fmtMoney(String(Math.abs(change.amount)))}`,
    node: (
      <span className={styles.change}>
        <span className={styles.delta} data-direction={change.amount > 0 ? "up" : "down"}>
          {sign}
          {fmtMoney(String(Math.abs(change.amount)))}
          {change.percent === null ? null : (
            <span className={styles.percent}>
              {" "}
              ({sign}
              {Math.abs(change.percent)}%)
            </span>
          )}
        </span>
        <span className={styles.previous}>
          was {fmtMoney(row.previousGross)} since {fmtDay(row.previousFrom)}
        </span>
      </span>
    ),
  };
}
