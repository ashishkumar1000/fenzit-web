import { Link } from "react-router";
import { Tabs } from "./Tabs";
import { LoadFailed } from "./LoadFailed";
import { SectionUnavailableArt } from "./SectionUnavailableArt";
import { HOLIDAY_TABS } from "../holidayTabs";
import styles from "./HolidaysUnavailable.module.css";

/**
 * The holidays section's failed load, shared by its three sibling pages: the
 * section header and tab strip stay put (the strip is the way out of the
 * failed panel, the same rule the Leave page follows) with the failed tab
 * marked, and only the panel below degrades to the sentence and its retry.
 * The greeting's name is loader data, so the failure header names the section
 * instead of the reader.
 */
export function HolidaysUnavailable({
  tab,
  message,
}: {
  /** The tab that failed — `HOLIDAY_TABS`' own value. */
  tab: (typeof HOLIDAY_TABS)[number]["value"];
  /** The page's failure sentence. */
  message: string;
}) {
  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <nav className={styles.crumbs} aria-label="Breadcrumb">
          <Link to="/admin" className={styles.crumbLink}>
            Workspace
          </Link>
          <span className={styles.crumbSep} aria-hidden="true">
            ›
          </span>
          <Link to="/admin/company" className={styles.crumbLink}>
            Settings
          </Link>
          <span className={styles.crumbSep} aria-hidden="true">
            ›
          </span>
          <span className={styles.crumbHere} aria-current="page">
            Holidays &amp; Time-off
          </span>
        </nav>
        <div className={styles.headRow}>
          <h1 className={styles.headTitle}>Holidays &amp; Time-off</h1>
        </div>
      </header>
      <Tabs basePath="/admin/company/holidays" tabs={[...HOLIDAY_TABS]} current={tab} />
      <section className={styles.card}>
        <LoadFailed art={<SectionUnavailableArt />}>{message}</LoadFailed>
      </section>
    </div>
  );
}
