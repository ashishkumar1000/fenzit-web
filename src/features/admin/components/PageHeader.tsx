import type { ReactNode } from "react";
import styles from "./PageHeader.module.css";

/**
 * The console page's header band: the breadcrumb bar and the page's own
 * heading block, held together as one section of the console main grid.
 *
 * The grid gaps its sections by --space-5, so the trail and the title it
 * names sat a full section apart — Payroll added its own --space-4 on top.
 * A trail and its title are one idea, so they sit --space-2 apart here, the
 * same rhythm as the Settings page's own header.
 */
export function PageHeader({ children }: { children: ReactNode }) {
  return <div className={styles.pageHeader}>{children}</div>;
}
