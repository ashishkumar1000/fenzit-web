import { ChevronLeft, ChevronRight } from "lucide-react";
import { Link } from "react-router";
import { shiftMonth } from "../../extrasMath";
import { fmtMonthHead } from "../../payrollFormat";
import styles from "./ExtrasMonthNav.module.css";

/**
 * Previous / Next month for extra payments (plain navigation, the loader
 * re-reads `?month=`), as one segmented pill with the month in the middle,
 * plus a way back to the salary month when another month is shown. Shared by
 * the Extra Payments tab and the profile's Extras card.
 */
export function ExtrasMonthNav({
  month,
  salaryMonth,
  hrefFor,
}: {
  month: string;
  salaryMonth: string;
  hrefFor: (month: string) => string;
}) {
  return (
    <nav className={styles.nav} aria-label="Month">
      <div className={styles.pill}>
        <Link to={hrefFor(shiftMonth(month, -1))} className={styles.step}>
          <ChevronLeft size={16} strokeWidth={1.75} aria-hidden="true" />
          Previous<span className={styles.srOnly}> month</span>
        </Link>
        <span className={styles.current} aria-current="page">
          {fmtMonthHead(month)}
        </span>
        <Link to={hrefFor(shiftMonth(month, 1))} className={`${styles.step} ${styles.next}`}>
          Next<span className={styles.srOnly}> month</span>
          <ChevronRight size={16} strokeWidth={1.75} aria-hidden="true" />
        </Link>
      </div>
      {month !== salaryMonth ? (
        <Link to={hrefFor(salaryMonth)} className={styles.back}>
          Back to {fmtMonthHead(salaryMonth)}
        </Link>
      ) : null}
    </nav>
  );
}
