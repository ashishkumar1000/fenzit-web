import { Link } from "react-router";
import { shiftMonth } from "../../extrasMath";
import { fmtMonthHead } from "../../payrollFormat";
import styles from "./ExtrasMonthNav.module.css";

/**
 * Previous / Next month links for extra payments (the profile Attendance
 * tab's idiom — plain navigation, the loader re-reads `?month=`), with a
 * way back to the salary month when another month is shown.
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
      <Link to={hrefFor(shiftMonth(month, -1))} className={styles.link}>
        ‹ Previous<span className={styles.srOnly}> month</span>
      </Link>
      <span className={styles.current} aria-current="page">
        {fmtMonthHead(month)}
      </span>
      <Link to={hrefFor(shiftMonth(month, 1))} className={styles.link}>
        Next<span className={styles.srOnly}> month</span> ›
      </Link>
      {month !== salaryMonth ? (
        <Link to={hrefFor(salaryMonth)} className={styles.link}>
          Back to {fmtMonthHead(salaryMonth)}
        </Link>
      ) : null}
    </nav>
  );
}
