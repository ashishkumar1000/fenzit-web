import { useState } from "react";
import { useFetcher } from "react-router";
import { Link } from "react-router";
import { ConfirmModuleDialog } from "../../settings/ConfirmModuleDialog";
import { OverrideControl, type OverrideChoice } from "../../settings/OverrideControl";
import { moduleChangeCopy } from "../../settings/settingsCopy";
import { fmtIstDay } from "../../format";
import type { Slice } from "../../slice";
import type { AppModuleMemberDetail } from "../../settings/settingsApi";
import type { MemberSaveResult } from "../../settings/settingsLoaders";
import { LoadFailed } from "../LoadFailed";
import { SectionCard } from "../SectionCard";
import styles from "./ProfileAppAccessPanel.module.css";

/** One component for this person: their own value, the company's, and who last
 *  changed it. A change asks first, in this person's name; the post then rides
 *  this route's action, so the panel revalidates. */
function AccessRow({
  row,
  userId,
  memberName,
}: {
  row: AppModuleMemberDetail["modules"][number];
  userId: string;
  memberName: string;
}) {
  const fetcher = useFetcher<MemberSaveResult>();
  const busy = fetcher.state !== "idle";
  const [pending, setPending] = useState<OverrideChoice | null>(null);
  const result = fetcher.data;
  const mine =
    result?.kind === "member-save" && result.userId === userId && result.moduleKey === row.key
      ? result
      : null;
  const saved = mine?.state === "done";
  const error = mine?.state === "error" ? mine.message : null;
  const changed =
    row.overrideEnabled !== null && row.updatedAt !== null
      ? `Changed by ${row.updatedByName ?? "a company owner"} on ${fmtIstDay(row.updatedAt)}`
      : null;

  return (
    <li className={styles.row}>
      <div className={styles.who}>
        <span className={styles.name}>{row.label}</span>
        <span className={styles.company}>Company setting: {row.companyEnabled ? "on" : "off"}</span>
        {changed !== null ? <span className={styles.changed}>{changed}</span> : null}
      </div>
      <div className={styles.action}>
        <OverrideControl
          value={row.overrideEnabled}
          name={row.label}
          busy={busy}
          onChange={(choice: OverrideChoice) => setPending(choice)}
        />
        {pending !== null ? (
          <ConfirmModuleDialog
            copy={moduleChangeCopy({
              moduleKey: row.key,
              label: row.label,
              scope: "person",
              next: pending === "company" ? null : pending === "on",
              personName: memberName,
              companyEnabled: row.companyEnabled,
              overrideCount: 0,
              managers: [],
            })}
            busy={busy}
            onCancel={() => setPending(null)}
            onConfirm={() => {
              const choice = pending;
              setPending(null);
              if (choice === null) return;
              void fetcher.submit(
                { intent: "app-module", moduleKey: row.key, value: choice },
                { method: "post" },
              );
            }}
          />
        ) : null}
        <span
          className={styles.state}
          data-state={error !== null ? "error" : undefined}
          role="status"
        >
          {error ?? (saved ? "Saved" : busy ? "Saving…" : "")}
        </span>
      </div>
    </li>
  );
}

/**
 * The profile's App access tab — the second door to the same switches Settings
 * owns. It is the person's own values only: the company default is shown on
 * every row, and "Company" means this person follows it.
 */
export function ProfileAppAccessPanel({
  access,
  memberName,
  isOwner = false,
}: {
  access: Slice<AppModuleMemberDetail>;
  memberName: string;
  /** The member record's real owner flag — the backend's write guard reads
   *  `memberships.is_owner`, not the app-module detail's role. */
  isOwner?: boolean;
}) {
  return (
    <div className={styles.stack}>
      <SectionCard
        title="App access"
        subtitle="These settings apply only to this employee. If a setting says Company, the employee follows the company choice."
        meta={
          <Link to="/admin/settings" className={styles.manageLink}>
            Manage settings for everyone
          </Link>
        }
      >
        {!access.ok ? (
          <LoadFailed retryLabel="Try again">
            We could not load this employee's app settings.
          </LoadFailed>
        ) : isOwner ? (
          <p className={styles.note}>
            {access.data.name ?? memberName} is the company owner. Their app access cannot be
            changed here.
          </p>
        ) : (
          <>
            {access.data.status !== "active" ? (
              <p className={styles.note}>
                This person is not active right now. These settings will apply when they become
                active.
              </p>
            ) : null}
            <ul className={styles.list}>
              {access.data.modules.map((row) => (
                <AccessRow
                  key={row.key}
                  row={row}
                  userId={access.data.userId}
                  memberName={access.data.name ?? memberName}
                />
              ))}
            </ul>
          </>
        )}
      </SectionCard>
    </div>
  );
}
