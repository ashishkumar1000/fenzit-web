import { Link } from "react-router";
import { Info } from "lucide-react";
import { fmtMonthHead } from "../../payrollFormat";
import type { PayrollMonthStatusView } from "../../payrollViews";
import styles from "./StagedExtrasNotice.module.css";

/**
 * 28-15: extra payments staged for the salary month, said above the month
 * card. Read from the salary month's own status, never a viewed month's.
 * Before a run they will simply be included. After one, two things can be
 * true at once: lines added since the run (another run includes them) and
 * lines the run skipped (an employee record must be fixed, or the line
 * cancelled). The status only carries `notInLastRun`, so the skipped ones are
 * `count - notInLastRun`; `hasCompletedRun` is the page's own run history,
 * which tells a skipped-only month apart from a never-run one. Nothing when
 * none are staged, or when an older backend sends no count.
 */
export function StagedExtrasNotice({
  month,
  status,
  hasCompletedRun,
}: {
  month: string;
  status: PayrollMonthStatusView;
  /** The month has a completed run (page history), not just staged lines. */
  hasCompletedRun: boolean;
}) {
  const staged = status.stagedExtras;
  if (staged === undefined || staged.count <= 0) return null;
  const monthName = fmtMonthHead(month);
  const late = hasCompletedRun ? staged.notInLastRun : 0;
  const skipped = Math.max(0, staged.count - late);
  const count = (n: number) => `${n} extra payment${n === 1 ? "" : "s"}`;
  if (!hasCompletedRun) {
    const one = staged.count === 1;
    return notice(
      `${count(staged.count)} staged for ${monthName}. ${one ? "It" : "They"} will be included when you calculate salary for ${monthName}.`,
      month,
    );
  }
  if (late > 0 && skipped === 0) {
    const one = late === 1;
    return notice(
      `${count(late)} added after ${monthName} was calculated. Calculate ${monthName} again to include ${one ? "it" : "them"}, or cancel any for employees who have left.`,
      month,
    );
  }
  if (late === 0) {
    const one = skipped === 1;
    return notice(
      `${count(skipped)} for ${monthName} ${one ? "was" : "were"} skipped in the last salary calculation. Fix the employee details and calculate ${monthName} again, or cancel ${one ? "it" : "them"}.`,
      month,
    );
  }
  return notice(
    `${count(staged.count)} for ${monthName} are not in the last salary calculation: ${late} added after it was calculated and ${skipped} skipped. Fix the employee details and calculate ${monthName} again, or cancel any for employees who have left.`,
    month,
  );
}

function notice(text: string, month: string) {
  return (
    <div className={styles.notice} role="status">
      <Info className={styles.icon} size={18} aria-hidden="true" />
      <p className={styles.text}>
        {text}{" "}
        <Link to={`/admin/company/payroll?tab=extras&month=${month}`} className={styles.link}>
          See extra payments
        </Link>
      </p>
    </div>
  );
}
