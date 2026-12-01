import { useState } from "react";
import { Link, useFetcher } from "react-router";
import {
  Briefcase,
  CalendarDays,
  CalendarPlus,
  History,
  MapPin,
  Receipt,
  Users,
} from "lucide-react";
import { Switch } from "../components/Switch";
import { ConfirmModuleDialog } from "./ConfirmModuleDialog";
import { moduleChangeCopy, overrideCountLabel, yourTeamWarning } from "./settingsCopy";
import type { SettingsActionResult } from "./settingsLoaders";
import type { AppModuleKey, AppModuleSettingRow } from "./settingsApi";
import styles from "./ComponentRow.module.css";

const GLYPHS: Record<AppModuleKey, React.JSX.Element> = {
  apply_leave: <CalendarPlus size={18} strokeWidth={1.75} aria-hidden="true" />,
  shift_location_policy: <MapPin size={18} strokeWidth={1.75} aria-hidden="true" />,
  my_month: <CalendarDays size={18} strokeWidth={1.75} aria-hidden="true" />,
  leave_history: <History size={18} strokeWidth={1.75} aria-hidden="true" />,
  payslips: <Receipt size={18} strokeWidth={1.75} aria-hidden="true" />,
  your_team: <Users size={18} strokeWidth={1.75} aria-hidden="true" />,
  create_jobs: <Briefcase size={18} strokeWidth={1.75} aria-hidden="true" />,
};

/**
 * One component's company-wide switch. Moving it asks first: the confirmation
 * names the scope and spells out what the employees lose or get back, so a
 * stray click cannot change what the whole company sees. The save is a fetcher
 * post after that, so the page stays where it is.
 */
export function ComponentRow({
  row,
  managers,
  openHref,
}: {
  row: AppModuleSettingRow;
  managers: Array<{ name: string | null; directReports: number }>;
  openHref: string;
}) {
  const fetcher = useFetcher<SettingsActionResult>();
  const busy = fetcher.state !== "idle";
  // The switch position the owner asked for, waiting on the confirmation.
  const [pending, setPending] = useState<boolean | null>(null);
  const asked = busy ? fetcher.formData?.get("enabled") : undefined;
  // While a save is in flight the switch shows what was asked for; the stored
  // value wins again as soon as the loader revalidates.
  const shown = asked === "true" ? true : asked === "false" ? false : row.companyEnabled;
  const result = fetcher.data;
  const saved =
    result?.kind === "company-save" && result.state === "done" && result.moduleKey === row.key;
  const error =
    result?.kind === "company-save" && result.state === "error" && result.moduleKey === row.key
      ? result.message
      : null;
  const warning = yourTeamWarning(row, managers);

  return (
    <li className={styles.row}>
      <span className={styles.icon} aria-hidden="true">
        {GLYPHS[row.key]}
      </span>
      <div className={styles.body}>
        <p className={styles.title}>{row.label}</p>
        <p className={styles.description}>{row.description}</p>
        {warning !== null ? <p className={styles.warning}>{warning}</p> : null}
        <div className={styles.meta}>
          <span>{overrideCountLabel(row.overrideCount)}</span>
          <Link to={openHref} className={styles.manage}>
            Manage
          </Link>
          <span
            className={styles.saveState}
            data-state={error !== null ? "error" : undefined}
            role="status"
          >
            {error ?? (saved ? "Saved" : busy ? "Saving…" : "")}
          </span>
        </div>
      </div>
      <span className={styles.control}>
        <Switch
          checked={shown}
          name={row.label}
          busy={busy}
          onChange={(next) => setPending(next)}
        />
        {pending !== null ? (
          <ConfirmModuleDialog
            copy={moduleChangeCopy({
              moduleKey: row.key,
              label: row.label,
              scope: "company",
              next: pending,
              companyEnabled: row.companyEnabled,
              overrideCount: row.overrideCount,
              managers,
            })}
            busy={busy}
            onCancel={() => setPending(null)}
            onConfirm={() => {
              const next = pending;
              setPending(null);
              if (next === null) return;
              void fetcher.submit(
                { intent: "company-save", moduleKey: row.key, enabled: String(next) },
                { method: "post" },
              );
            }}
          />
        ) : null}
      </span>
    </li>
  );
}
