import { TriangleAlert } from "lucide-react";
import { fmtMonthHead, fmtNextMonth } from "../../payrollFormat";
import type { PayrollMonthStatusView } from "../../payrollViews";
import styles from "./RunsReminder.module.css";

/**
 * The salary month's reminder (28-3, 28-5 D4). The phase and the owner word
 * come from the backend; the owner/non-owner choice is `isOwner`, never
 * `canLock` (an owner whose state gate fails must not read their own name as
 * the person who needs to lock). Nothing shows for a past month or before the
 * salary month has ended.
 */
export function RunsReminder({
  status,
  ownerName,
  isOwner,
  month,
  viewingOther,
}: {
  status: PayrollMonthStatusView;
  ownerName: string | null;
  isOwner: boolean;
  month: string;
  viewingOther: boolean;
}) {
  const phase = status.reminderPhase;
  if (viewingOther || phase === null) return null;
  const monthLabel = fmtMonthHead(month);
  if (phase === "overdue") {
    return (
      <div className={styles.overdue} role="alert">
        <TriangleAlert size={16} className={styles.icon} aria-hidden="true" />
        <p className={styles.overdueText}>
          Wages for {monthLabel} are overdue. Pay employees by the 7th of the next month.
        </p>
      </div>
    );
  }
  if (phase !== "due" && phase !== "awaitingLock") return null;
  const owner = (ownerName ?? "").trim() || "The company owner";
  const payBy = fmtNextMonth(month);
  const text =
    phase === "due"
      ? `Calculate salary for ${monthLabel} — pay employees by 7 ${payBy}`
      : isOwner
        ? `Review and lock ${monthLabel} — pay employees by 7 ${payBy}`
        : `${owner} needs to review and lock ${monthLabel}`;
  return (
    <div className={styles.calm} role="status">
      <p className={styles.text}>{text}</p>
    </div>
  );
}
