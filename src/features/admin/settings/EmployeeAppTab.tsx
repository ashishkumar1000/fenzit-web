import { Link } from "react-router";
import { ComponentRow } from "./ComponentRow";
import { componentSheetHref, overrideCountLabel } from "./settingsCopy";
import type { AppModuleSettings } from "./settingsApi";
import styles from "./EmployeeAppTab.module.css";

/**
 * The Employee app tab: the seven company-wide switches, then one summary of
 * where an individual's own setting differs. A component's "Manage" and its
 * line here open the same sheet.
 */
export function EmployeeAppTab({ settings }: { settings: AppModuleSettings }) {
  const exceptions = settings.modules.filter((row) => row.overrideCount > 0);

  return (
    <div className={styles.tab}>
      <section className={styles.card} aria-labelledby="company-settings-title">
        <div className={styles.cardHead}>
          <h2 id="company-settings-title" className={styles.cardTitle}>
            Settings for everyone
          </h2>
          <p className={styles.cardHelp}>
            These settings apply to everyone in your company, unless you choose a different setting
            for someone.
          </p>
        </div>
        <ul className={styles.list}>
          {settings.modules.map((row) => (
            <ComponentRow
              key={row.key}
              row={row}
              managers={settings.managersWithReports}
              openHref={componentSheetHref(row.key)}
            />
          ))}
        </ul>
      </section>

      <section className={styles.card} aria-labelledby="exceptions-title">
        <div className={styles.cardHead}>
          <h2 id="exceptions-title" className={styles.cardTitle}>
            People with different settings
          </h2>
          {exceptions.length === 0 ? (
            <p className={styles.cardHelp}>
              Everyone follows the company settings. No one has a separate setting.
            </p>
          ) : (
            <p className={styles.cardHelp}>
              Everyone else follows the company settings. Open a feature to see who has a different
              setting and why.
            </p>
          )}
        </div>
        {exceptions.length > 0 ? (
          <ul className={styles.exceptions}>
            {exceptions.map((row) => (
              <li key={row.key} className={styles.exception}>
                <Link to={componentSheetHref(row.key)} className={styles.exceptionLink}>
                  {row.label}
                </Link>
                <span className={styles.exceptionCount}>
                  {overrideCountLabel(row.overrideCount)}
                </span>
              </li>
            ))}
          </ul>
        ) : null}
      </section>
    </div>
  );
}
