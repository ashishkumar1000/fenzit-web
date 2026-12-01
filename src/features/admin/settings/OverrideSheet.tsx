import { Form, Link, useFetcher, useNavigate } from "react-router";
import { useId, useRef, useState } from "react";
import { X } from "lucide-react";
import { ConfirmModuleDialog } from "./ConfirmModuleDialog";
import { OverrideControl, type OverrideChoice } from "./OverrideControl";
import { moduleChangeCopy } from "./settingsCopy";
import type { SettingsActionResult } from "./settingsLoaders";
import type {
  AppModuleKey,
  AppModuleMemberRow,
  AppModuleMembersPage,
  AppModuleSettingRow,
} from "./settingsApi";
import styles from "./OverrideSheet.module.css";

/** One person's row: who they are, the three-way control, and this row's save
 *  state. A change asks first — the same confirmation the company switch uses,
 *  in this person's name — and the post is a fetcher, so the sheet never closes
 *  on a save. */
function MemberRow({
  member,
  moduleKey,
  label,
  companyEnabled,
}: {
  member: AppModuleMemberRow;
  moduleKey: AppModuleKey;
  label: string;
  companyEnabled: boolean;
}) {
  const fetcher = useFetcher<SettingsActionResult>();
  const busy = fetcher.state !== "idle";
  const [pending, setPending] = useState<OverrideChoice | null>(null);
  const result = fetcher.data;
  const mine =
    result?.kind === "member-save" &&
    result.userId === member.userId &&
    result.moduleKey === moduleKey
      ? result
      : null;
  const saved = mine?.state === "done";
  const error = mine?.state === "error" ? mine.message : null;
  const value = member.overrides[moduleKey] ?? null;

  return (
    <li className={styles.member}>
      <div className={styles.who}>
        <span className={styles.name}>{member.name ?? "Name not available"}</span>
        <span className={styles.code}>{member.employeeCode}</span>
      </div>
      <div className={styles.action}>
        <OverrideControl
          value={value}
          name={label}
          busy={busy}
          onChange={(choice: OverrideChoice) => setPending(choice)}
        />
        {pending !== null ? (
          <ConfirmModuleDialog
            copy={moduleChangeCopy({
              moduleKey,
              label,
              scope: "person",
              next: pending === "company" ? null : pending === "on",
              personName: member.name,
              companyEnabled,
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
                { intent: "member-save", userId: member.userId, moduleKey, value: choice },
                { method: "post" },
              );
            }}
          />
        ) : null}
        <span
          className={styles.rowState}
          data-state={error !== null ? "error" : undefined}
          role="status"
        >
          {error ?? (saved ? "Saved" : busy ? "Saving…" : "")}
        </span>
      </div>
    </li>
  );
}

function sheetHref(component: AppModuleKey, q: string, page: number): string {
  const params = new URLSearchParams({ tab: "employee-app", component });
  if (q !== "") params.set("q", q);
  if (page > 1) params.set("page", String(page));
  return `/admin/settings?${params.toString()}`;
}

/**
 * The per-component exception sheet. It is a native modal `<dialog>`: focus
 * containment, the top layer, `::backdrop` and Escape come from the element,
 * and the browser returns focus to the invoker. The open sheet lives in the
 * address, so a refresh or a shared link lands on the same roster; closing it
 * navigates back to the tab.
 */
export function OverrideSheet({
  component,
  module,
  members,
  search,
  page,
  closeHref,
}: {
  component: AppModuleKey;
  module: AppModuleSettingRow;
  members: AppModuleMembersPage;
  search: string;
  page: number;
  closeHref: string;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  // Once the owner has dismissed it, a re-render must not reopen it while the
  // address is still being rewritten.
  const dismissed = useRef(false);
  const navigate = useNavigate();
  const titleId = useId();
  const searchId = useId();

  const lastPage = Math.max(1, Math.ceil(members.total / members.pageSize));
  const close = () => {
    dismissed.current = true;
    navigate(closeHref, { replace: true });
  };

  return (
    <dialog
      ref={(el) => {
        dialogRef.current = el;
        if (el !== null && !el.open && !dismissed.current) {
          el.showModal();
          searchRef.current?.focus();
        }
      }}
      className={styles.sheet}
      aria-labelledby={titleId}
      onClose={close}
      // Only a genuine backdrop press closes it — the panel keeps its own
      // padding, so no click inside the sheet can be mistaken for one.
      onClick={(event) => {
        if (event.target === dialogRef.current) dialogRef.current?.close();
      }}
    >
      <div className={styles.panel}>
        <header className={styles.head}>
          <div className={styles.headText}>
            <h1 id={titleId} className={styles.title}>
              People with their own setting — {module.label}
            </h1>
            <p className={styles.hint}>
              Everyone else follows the company setting, which is{" "}
              {module.companyEnabled ? "on" : "off"}.
            </p>
          </div>
          <button type="button" className={styles.close} onClick={close} aria-label="Close">
            <X size={20} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </header>

        <Form method="get" className={styles.searchForm}>
          <input type="hidden" name="tab" value="employee-app" />
          <input type="hidden" name="component" value={component} />
          <label htmlFor={searchId} className={styles.searchLabel}>
            Search by employee name or ID
          </label>
          <div className={styles.searchRow}>
            <input
              ref={searchRef}
              id={searchId}
              name="q"
              type="search"
              defaultValue={search}
              placeholder="Enter a name or employee ID"
              className={styles.input}
              autoFocus
            />
            <button type="submit" className={styles.searchButton}>
              Search
            </button>
          </div>
        </Form>

        <div className={styles.listWrap}>
          {members.rows.length === 0 ? (
            <p className={styles.empty}>
              {search === "" ? "No one has a separate setting yet." : `No one matches “${search}”.`}
            </p>
          ) : (
            <ul className={styles.list}>
              {members.rows.map((member) => (
                <MemberRow
                  key={member.userId}
                  member={member}
                  moduleKey={component}
                  label={module.label}
                  companyEnabled={module.companyEnabled}
                />
              ))}
            </ul>
          )}
        </div>

        {lastPage > 1 ? (
          <footer className={styles.foot}>
            <span className={styles.range}>
              {`${(members.page - 1) * members.pageSize + 1}–${Math.min(
                members.page * members.pageSize,
                members.total,
              )} of ${members.total}`}
            </span>
            <span className={styles.pager}>
              {page > 1 ? (
                <Link className={styles.pageLink} to={sheetHref(component, search, page - 1)}>
                  Previous
                </Link>
              ) : null}
              {page < lastPage ? (
                <Link className={styles.pageLink} to={sheetHref(component, search, page + 1)}>
                  Next
                </Link>
              ) : null}
            </span>
          </footer>
        ) : null}
      </div>
    </dialog>
  );
}
