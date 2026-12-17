import { ChevronDown, ChevronRight, ChevronUp, History as HistoryIcon, Lock } from "lucide-react";
import { Fragment, useState } from "react";
import { Link } from "react-router";
import { fmtWhen } from "../../format";
import { fmtMonthHead } from "../../payrollFormat";
import type { PayrollRunView } from "../../payrollRunApi";
import { EmptyState } from "../EmptyState";
import { TableScroll } from "../Table";
import { HistoryArt } from "./HistoryArt";
import styles from "./RunsHistoryCard.module.css";

/** The BE answers the newest 50 runs. A full answer may have cut the oldest
 *  ones, so only a shorter answer can say a run is a month's first. */
const RUN_LIMIT = 50;

const STATUS_WORDS: Record<PayrollRunView["status"], string> = {
  queued: "Waiting to start",
  running: "In progress",
  completed: "Completed",
  failed: "Failed",
};

function StatusPill({ status }: { status: PayrollRunView["status"] }) {
  return (
    <span className={styles.statusPill} data-status={status}>
      <span className={styles.statusDot} aria-hidden="true" />
      {STATUS_WORDS[status]}
    </span>
  );
}

/** Where a month row goes. The salary month's own row opens the plain Runs
 *  page — `?month=` there would read as a past-month view (D15). */
function monthHref(month: string, salaryMonth: string): string {
  return month === salaryMonth
    ? "/admin/company/payroll?tab=runs"
    : `/admin/company/payroll?tab=runs&month=${month}`;
}

/** The company's run history (the BE answers the newest 50), moved out of
 *  RunsPanel (ledger 1809). One line per month; the month's earlier runs sit
 *  on a timeline beneath it, one tap away. */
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
  const complete = history.length < RUN_LIMIT;
  const toggle = (month: string) =>
    setOpen((cur) => {
      const next = new Set(cur);
      if (!next.delete(month)) next.add(month);
      return next;
    });

  const head = (
    <div className={styles.head}>
      <div className={styles.titleRow}>
        <span className={styles.icon} aria-hidden="true">
          <HistoryIcon size={18} />
        </span>
        <h2 className={styles.panelTitle}>History</h2>
      </div>
      <HistoryArt />
    </div>
  );

  if (history.length === 0) {
    return (
      <div className={styles.card}>
        {head}
        <EmptyState
          art="setup"
          headingLevel={3}
          title="No salary has been calculated yet."
          description="Once you calculate salary for a month, it will appear here."
        />
      </div>
    );
  }

  // The history is newest first, so the first run seen for a month is its
  // latest one — the run the month page shows. The month's earlier runs sit
  // behind the toggle and have no link (it would open the same page).
  const byMonth = new Map<string, PayrollRunView[]>();
  for (const run of history) {
    const list = byMonth.get(run.month);
    if (list) list.push(run);
    else byMonth.set(run.month, [run]);
  }
  const latestMonth = history[0].month;

  return (
    <div className={styles.card}>
      {head}
      <TableScroll label="Payroll runs table" className={styles.tableWrap}>
        <table className={styles.table} aria-label="Payroll runs table">
          <thead>
            <tr>
              <th scope="col" className={`${styles.th} ${styles.thMonth}`}>
                Month
              </th>
              <th scope="col" className={styles.th}>
                Status
              </th>
              <th scope="col" className={`${styles.th} ${styles.thSlips}`}>
                Payslips
              </th>
              <th scope="col" className={`${styles.th} ${styles.thWhen}`}>
                Started on
              </th>
            </tr>
          </thead>
          <tbody>
            {[...byMonth.entries()].map(([month, runs]) => {
              const [run, ...earlier] = runs;
              const expanded = open.has(month);
              const linkable = month !== chosenMonth;
              const href = monthHref(month, salaryMonth);
              return (
                <Fragment key={month}>
                  <tr className={styles.monthRow}>
                    <td className={`${styles.cell} ${styles.monthCell}`}>
                      <span className={styles.monthLine}>
                        {linkable ? (
                          <Link to={href} className={styles.monthLink}>
                            {fmtMonthHead(month)}
                          </Link>
                        ) : (
                          <strong className={styles.monthName}>{fmtMonthHead(month)}</strong>
                        )}
                        {month === latestMonth ? (
                          <span className={styles.latestChip}>Latest</span>
                        ) : null}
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
                            {expanded ? "Hide" : "Show"} {earlier.length} earlier{" "}
                            {earlier.length === 1 ? "run" : "runs"}
                            {expanded ? (
                              <ChevronUp size={14} aria-hidden="true" />
                            ) : (
                              <ChevronDown size={14} aria-hidden="true" />
                            )}
                          </button>
                        ) : null}
                      </span>
                    </td>
                    <td className={styles.cell}>
                      <StatusPill status={run.status} />
                    </td>
                    <td className={`${styles.cell} ${styles.slipsCell}`}>
                      {run.summary?.payslips ?? "—"}
                    </td>
                    <td className={styles.cell}>
                      <span className={styles.whenRow}>
                        <span className={styles.when}>{fmtWhen(run.startedAt)}</span>
                        {linkable ? (
                          <Link to={href} className={styles.viewMore}>
                            View
                            <ChevronRight size={14} aria-hidden="true" />
                          </Link>
                        ) : null}
                      </span>
                    </td>
                  </tr>
                  {earlier.length > 0 ? (
                    // One cell for the month's earlier runs: it lets the block
                    // unfold as a whole, while the columns stay aligned with
                    // the month above (the list repeats their widths).
                    <tr className={styles.railRow}>
                      <td colSpan={4} className={styles.railCell}>
                        <div className={styles.railWrap} data-open={expanded}>
                          <div className={styles.railInner}>
                            <ul className={styles.earlierList}>
                              {earlier.map((old, index) => {
                                // Newest first, so the month's newest run is
                                // #n; the ordinal only says where a run sits
                                // in the month.
                                const ordinal = earlier.length - index;
                                return (
                                  <li key={old.id} className={styles.earlierItem}>
                                    <span className={styles.rail} aria-hidden="true" />
                                    <span className={styles.railDot} aria-hidden="true" />
                                    <span className={styles.runCell}>
                                      <span className={styles.runNo}>Run #{ordinal}</span>
                                      <span className={styles.runNote}>
                                        {ordinal === 1 && complete
                                          ? "Initial calculation"
                                          : "Earlier calculation"}
                                      </span>
                                    </span>
                                    <span className={styles.listCell}>
                                      <StatusPill status={old.status} />
                                    </span>
                                    <span className={`${styles.listCell} ${styles.slipsCell}`}>
                                      {old.summary?.payslips ?? "—"}
                                    </span>
                                    <span className={`${styles.listCell} ${styles.whenCell}`}>
                                      <span className={styles.when}>{fmtWhen(old.startedAt)}</span>
                                    </span>
                                  </li>
                                );
                              })}
                            </ul>
                          </div>
                        </div>
                      </td>
                    </tr>
                  ) : null}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </TableScroll>
    </div>
  );
}
