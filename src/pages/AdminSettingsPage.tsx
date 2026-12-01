import { Link, useLoaderData, useRevalidator } from "react-router";
import { Tabs } from "../features/admin/components/Tabs";
import { EmployeeAppTab } from "../features/admin/settings/EmployeeAppTab";
import { OverrideSheet } from "../features/admin/settings/OverrideSheet";
import type { AdminSettingsData } from "../features/admin/settings/settingsLoaders";
import styles from "./AdminSettingsPage.module.css";

/** The strip's tabs. One today; the page is built to take more. */
const SETTINGS_TABS = [{ value: "employee-app", label: "Employee app" }];

/**
 * The owner's Settings page. Employee app is its first tab: seven company-wide
 * switches, and a second door to one person's exceptions. The URL owns the tab
 * and the open sheet, so every state is shareable and a refresh keeps it.
 */
export function AdminSettingsPage() {
  const data = useLoaderData<AdminSettingsData>();
  const revalidator = useRevalidator();
  const tab = data.state === "ok" ? data.tab : "employee-app";

  const sheetModule =
    data.state === "ok" && data.component !== null
      ? data.settings.modules.find((row) => row.key === data.component)
      : undefined;

  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <nav className={styles.crumbs} aria-label="Breadcrumb">
          <Link to="/admin" className={styles.crumbRoot}>
            Console
          </Link>
          <span className={styles.crumbSep} aria-hidden="true">
            ›
          </span>
          <span className={styles.crumbHere} aria-current="page">
            Settings
          </span>
        </nav>
        <h1 className={styles.title}>Settings</h1>
        <p className={styles.lede}>
          Choose what employees can use in the Fenzit app. Changes will appear on their phones the
          next time they open the app.
        </p>
      </header>

      <Tabs basePath="/admin/settings" tabs={SETTINGS_TABS} current={tab} />

      {data.state === "failed" ? (
        <section className={styles.failed} role="alert">
          <h2 className={styles.failedTitle}>We could not load these settings.</h2>
          <p className={styles.failedHelp}>
            {data.reason === "unavailable"
              ? "These settings are not available on the server yet. Please try again after the server is updated."
              : "We could not connect to the server. Please try again. No changes were made."}
          </p>
          <button
            type="button"
            className={styles.retry}
            onClick={() => {
              void revalidator.revalidate();
            }}
          >
            {revalidator.state === "loading" ? "Trying…" : "Try again"}
          </button>
        </section>
      ) : (
        <EmployeeAppTab settings={data.settings} />
      )}

      {data.state === "ok" &&
      data.component !== null &&
      data.members !== null &&
      sheetModule !== undefined ? (
        <OverrideSheet
          component={data.component}
          module={sheetModule}
          members={data.members}
          search={data.search}
          page={data.page}
          closeHref="/admin/settings"
        />
      ) : null}
    </div>
  );
}
