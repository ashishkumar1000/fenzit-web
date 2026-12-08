import { Link, useLoaderData, useRevalidator } from "react-router";
import { SettingsUnavailableArt } from "../features/admin/components/SettingsUnavailableArt";
import { Tabs } from "../features/admin/components/Tabs";
import { EmployeeAppTab } from "../features/admin/settings/EmployeeAppTab";
import { OverrideSheet } from "../features/admin/settings/OverrideSheet";
import { ProfileTab } from "../features/admin/settings/ProfileTab";
import type { AdminSettingsData } from "../features/admin/settings/settingsLoaders";
import styles from "./AdminSettingsPage.module.css";

/**
 * The console's Settings page. Profile is every person's own tab; Employee
 * app is the owner's. The URL owns the tab and the open sheet, so every state
 * is shareable and a refresh keeps it.
 */
export function AdminSettingsPage() {
  const data = useLoaderData<AdminSettingsData>();
  const revalidator = useRevalidator();

  const sheetModule =
    data.state === "ok" && data.tab === "employee-app" && data.component !== null
      ? data.settings.modules.find((row) => row.key === data.component)
      : undefined;

  const lede =
    data.state === "ok" && data.tab === "profile"
      ? "Your details, and how your team sees you."
      : "Choose what employees can use in the Fenzit app. Changes will appear on their phones the next time they open the app.";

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
        <p className={styles.lede}>{lede}</p>
      </header>

      {/* The strip renders from what the role read already knows, so an
          owner whose Employee-app read failed can still open Profile. */}
      {data.tabs !== undefined ? (
        <Tabs
          basePath="/admin/settings"
          tabs={data.tabs}
          current={data.tab ?? data.tabs[0].value}
        />
      ) : null}

      {data.state === "failed" ? (
        <section className={styles.failed} role="alert">
          <div className={styles.failedArt}>
            <SettingsUnavailableArt />
          </div>
          <div className={styles.failedBody}>
            <h2 className={styles.failedTitle}>We could not load these settings.</h2>
            <p className={styles.failedHelp}>
              {data.reason === "unavailable"
                ? "These settings are not available on the server yet. Please try again after the server is updated."
                : "We could not connect to the server. Please try again. No changes were made."}
            </p>
            <button
              type="button"
              className={styles.retry}
              disabled={revalidator.state !== "idle"}
              onClick={() => {
                void revalidator.revalidate();
              }}
            >
              {revalidator.state !== "idle" ? "Trying…" : "Try again"}
            </button>
          </div>
        </section>
      ) : (
        <>
          {data.tab === "employee-app" ? (
            <EmployeeAppTab settings={data.settings} />
          ) : (
            <ProfileTab profile={data.profile} businessTypes={data.businessTypes} />
          )}
        </>
      )}

      {data.state === "ok" &&
      data.tab === "employee-app" &&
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
