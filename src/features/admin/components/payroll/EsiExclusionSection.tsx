import { Lock, Search, Users, X } from "lucide-react";
import { Form, Link, useActionData, useNavigation } from "react-router";
import { useId, useRef, useState } from "react";
import type { adminPayrollAction } from "../../payrollAction";
import type { PayrollEsiExclusionsView } from "../../payrollViews";
import type { MemberRow } from "../../companyApi";
import { PAY_BLOCKED_REASON, payRoster, useCallerId } from "../../payPickers";
import { Spinner } from "../../../../components/ui/Spinner";
import styles from "./EsiExclusionSection.module.css";
import panel from "./StatutoryPanel.module.css";
import {
  ROSTER_SCOPES,
  emptyDescription,
  emptyTitle,
  initialsOf,
  isEsiExclusionsResult,
  type RosterScope,
} from "./esiExclusionCopy";
import { LoadFailed } from "../LoadFailed";
import { EmptyState } from "../EmptyState";

/**
 * The ESI exclusion roster: the count and the dialog that stops named
 * employees from ESI. Only an employee carrying an ESI number can be
 * stopped — everyone else is never deducted, so their row is locked.
 * The card's chrome is the statutory panel's one idiom (StatutoryPanel.module.css);
 * this file owns only the ESI copy and behaviour.
 */

type SliceOf<T> = { ok: true; data: T } | { ok: false };

export function EsiExclusionSection({
  members,
  esiExclusions,
}: {
  members: MemberRow[];
  esiExclusions: SliceOf<PayrollEsiExclusionsView>;
}) {
  const action = useActionData<typeof adminPayrollAction>();
  const result =
    action !== undefined && isEsiExclusionsResult(action, "esi-exclusions-save") ? action : null;
  const busy = useNavigation().formData?.get("intent") === "esi-exclusions-save";
  const callerId = useCallerId();
  const roster = payRoster(members, callerId, (status) => status === "active");
  const excluded = new Set(esiExclusions.ok ? esiExclusions.data.membershipIds : []);
  // Only a person with an ESI number is deducted by default, so only they can
  // be stopped. Everyone else is locked off — the run engine never touches them.
  const configured = new Set(esiExclusions.ok ? esiExclusions.data.configuredMembershipIds : []);
  const missingEsi = new Set(
    esiExclusions.ok ? esiExclusions.data.missingEsiNumberMembershipIds : [],
  );
  const isLocked = (row: MemberRow) => !configured.has(row.membershipId);
  // A caller who may not pay-edit this employee cannot change their ESI.
  const isBlocked = (row: MemberRow) => row.canEditPay === false;
  const missingNote = (row: MemberRow): string =>
    missingEsi.has(row.membershipId) ? "Missing ESI number" : "Missing ESI details";
  // "Right now" is the same set the dialog can switch.
  const count = esiExclusions.ok
    ? roster.filter((row) => configured.has(row.membershipId) && excluded.has(row.membershipId))
        .length
    : null;

  const dialogRef = useRef<HTMLDialogElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const titleId = useId();
  const ledeId = useId();
  const sectionTitleId = useId();
  // Close once on the success it just received; a refusal keeps the roster
  // and the owner's toggles on screen.
  const closedForRef = useRef<unknown>(null);
  const [drafts, setDrafts] = useState<Record<string, boolean> | null>(null);
  const [query, setQuery] = useState("");
  const [scope, setScope] = useState<RosterScope>("all");

  // A stale exclusion on someone without an ESI number is not a stop: they
  // are never deducted anyway, so the row reads as covered.
  const isExcluded = (row: MemberRow) =>
    configured.has(row.membershipId) && excluded.has(row.membershipId);
  const draftOf = (row: MemberRow) => drafts?.[row.userId] ?? isExcluded(row);
  const open = () => {
    const next: Record<string, boolean> = {};
    for (const row of roster) next[row.userId] = isExcluded(row);
    setDrafts(next);
    setQuery("");
    setScope("all");
    dialogRef.current?.showModal();
    searchRef.current?.focus();
  };
  // Only rows the dialog seeded: a revalidation can add a roster row while
  // the dialog is open, and that row is not the owner's to post.
  const changes = roster.filter(
    (row) =>
      !isBlocked(row) &&
      drafts !== null &&
      row.userId in drafts &&
      drafts[row.userId] !== isExcluded(row),
  );
  const draftCount = roster.filter((row) => draftOf(row)).length;
  if (
    result?.state === "done" &&
    dialogRef.current?.open === true &&
    closedForRef.current !== result
  ) {
    closedForRef.current = result;
    dialogRef.current.close();
  }
  const needle = query.trim().toLowerCase();
  const shown = roster.filter((row) => {
    const inScope =
      scope === "all" || (scope === "with" ? configured.has(row.membershipId) : isLocked(row));
    if (!inScope) return false;
    if (needle === "") return true;
    return `${row.name ?? ""} ${row.employeeCode}`.toLowerCase().includes(needle);
  });

  return (
    <section
      className={`${panel.exclusionSection} ${styles.root}`}
      aria-labelledby={sectionTitleId}
    >
      <div className={panel.exclusionHead}>
        <h3 id={sectionTitleId} className={panel.sectionTitle}>
          Exclusions
        </h3>
        <p className={panel.exclusionLine}>Employees excluded from ESI deduction</p>
        {esiExclusions.ok ? (
          <span className={panel.countPill}>
            <strong className={panel.countValue}>{count}</strong> excluded
          </span>
        ) : null}
        {esiExclusions.ok ? (
          <button type="button" className={panel.manageButton} onClick={open} disabled={busy}>
            <Users size={16} strokeWidth={2} aria-hidden="true" />
            Manage exclusions
          </button>
        ) : null}
      </div>

      {esiExclusions.ok ? null : <LoadFailed>We could not load the ESI exclusions.</LoadFailed>}

      <dialog
        ref={dialogRef}
        className={panel.exclusionDialog}
        aria-labelledby={titleId}
        aria-describedby={ledeId}
        onClick={(event) => {
          if (event.target === dialogRef.current) dialogRef.current?.close();
        }}
      >
        <div className={panel.exclusionDialogHead}>
          <div>
            <h2 id={titleId} className={panel.exclusionDialogTitle}>
              Employees not covered by ESI
            </h2>
            <p id={ledeId} className={panel.exclusionDialogLede}>
              Turn on the employees who should not pay ESI. Employees missing an ESI number stay
              locked, because ESI never applies to them.
            </p>
          </div>
          <button
            type="button"
            className={panel.rulesClose}
            aria-label="Close employee list"
            onClick={() => dialogRef.current?.close()}
          >
            <X size={20} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>

        <div className={panel.exclusionToolbar}>
          <label className={panel.searchField}>
            <Search size={16} strokeWidth={2} aria-hidden="true" />
            <input
              ref={searchRef}
              type="search"
              autoComplete="off"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search employee…"
              aria-label="Search employee"
            />
          </label>
          <div className={panel.scopeFilter} role="group" aria-label="Show employees">
            {ROSTER_SCOPES.map((option) => (
              <button
                key={option.value}
                type="button"
                className={scope === option.value ? panel.scopeChipActive : panel.scopeChip}
                aria-pressed={scope === option.value}
                onClick={() => setScope(option.value)}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        {shown.length === 0 ? (
          <div className={panel.rosterEmpty}>
            <EmptyState
              art="list"
              headingLevel={3}
              title={emptyTitle(needle, scope)}
              description={emptyDescription(needle, scope)}
            />
          </div>
        ) : (
          <ul className={panel.rosterList}>
            {shown.map((row) => {
              const lockedNow = isLocked(row);
              const blockedNow = !lockedNow && isBlocked(row);
              const note = lockedNow ? missingNote(row) : blockedNow ? PAY_BLOCKED_REASON : null;
              return (
                <li key={row.userId} className={panel.rosterRow} data-locked={lockedNow}>
                  <span className={panel.rosterAvatar} aria-hidden="true">
                    {initialsOf(row.name)}
                  </span>
                  <Link
                    className={panel.rosterWho}
                    to={`/admin/company/employees/${row.userId}?tab=master`}
                    aria-label={`View ${row.name ?? "this employee"}`}
                  >
                    <strong className={panel.rosterName}>{row.name ?? "No name"}</strong>
                    <small className={panel.rosterCode}>{row.employeeCode}</small>
                  </Link>
                  <span className={panel.rosterAction}>
                    {note !== null ? (
                      <small className={panel.lockedNote}>
                        <Lock
                          size={12}
                          strokeWidth={2}
                          className={panel.lockGlyph}
                          aria-hidden="true"
                        />
                        {note}
                      </small>
                    ) : null}
                    {lockedNow || blockedNow ? null : (
                      <span className={panel.rosterMeaning} data-excluded={draftOf(row)}>
                        {draftOf(row) ? "Does not pay ESI" : "Pays ESI"}
                      </span>
                    )}
                    <label className={panel.rowSwitch} data-locked={lockedNow || blockedNow}>
                      <input
                        type="checkbox"
                        checked={lockedNow ? false : draftOf(row)}
                        disabled={lockedNow || blockedNow}
                        aria-label={
                          lockedNow
                            ? `${row.name ?? "This employee"} does not pay ESI — ${note ?? "Missing ESI details"}`
                            : blockedNow
                              ? `Cannot change ESI for ${row.name ?? "this employee"} — ${PAY_BLOCKED_REASON}`
                              : `Do not deduct ESI from ${row.name ?? "this employee"}`
                        }
                        onChange={(event) =>
                          setDrafts(
                            drafts === null
                              ? null
                              : { ...drafts, [row.userId]: event.target.checked },
                          )
                        }
                      />
                      <span className={panel.switchTrack} aria-hidden="true" />
                    </label>
                  </span>
                </li>
              );
            })}
          </ul>
        )}

        {result?.state === "error" ? (
          <p className={panel.dialogError} role="alert">
            {result.message}
          </p>
        ) : null}

        <Form method="post" className={panel.exclusionForm}>
          <input type="hidden" name="intent" value="esi-exclusions-save" />
          {changes.map((row) => (
            <input
              key={row.userId}
              type="hidden"
              name="change"
              value={`${row.userId}:${drafts?.[row.userId] ?? false}`}
            />
          ))}
          <div className={panel.exclusionDialogFooter}>
            <span className={panel.toolbarCount}>{draftCount} excluded after saving</span>
            <div className={panel.dialogActions}>
              <button
                type="button"
                className={panel.cancelButton}
                onClick={() => dialogRef.current?.close()}
              >
                Cancel
              </button>
              <button
                type="submit"
                className={panel.saveButton}
                disabled={changes.length === 0 || busy}
              >
                {busy ? <Spinner size={13} /> : null}
                {busy ? "Saving…" : "Save changes"}
              </button>
            </div>
          </div>
        </Form>
      </dialog>
    </section>
  );
}
