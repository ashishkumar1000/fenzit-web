import { Link } from "react-router";
import { EMPLOYEES_PATH } from "./employeeTabs";
import styles from "./ImportBreadcrumb.module.css";

/** Console › Employees › Bulk import, on every import screen. */
export function ImportBreadcrumb({ current }: { current: string }) {
  return (
    <nav className={styles.crumbs} aria-label="Page location">
      <Link to="/admin" className={styles.root}>
        Console
      </Link>
      <span className={styles.sep} aria-hidden="true">
        ›
      </span>
      <Link to={EMPLOYEES_PATH} className={styles.root}>
        Employees
      </Link>
      <span className={styles.sep} aria-hidden="true">
        ›
      </span>
      <span className={styles.here} aria-current="page">
        {current}
      </span>
    </nav>
  );
}
