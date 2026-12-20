import { ClipboardCheck, Info, Lock, Search, Users, X } from "lucide-react";
import { Form, Link, useActionData, useNavigation, useSubmit } from "react-router";
import { useId, useRef, useState } from "react";
import type { adminPayrollAction } from "../../payrollAction";
import { fmtDay } from "../../format";
import { esiEffectiveStart } from "../../esiForm";
import type { PayrollPfConfigView, PayrollPfExclusionsView } from "../../payrollViews";
import type { MemberRow } from "../../companyApi";
import { PAY_BLOCKED_REASON, payRoster, useCallerId } from "../../payPickers";
import { Spinner } from "../../../../components/ui/Spinner";
import styles from "./StatutoryPanel.module.css";
import { StatuteStateChip } from "./StatuteStateChip";
import { LoadFailed } from "../LoadFailed";
import { EmptyState } from "../EmptyState";

/**
 * The statutory half of the Deductions tab, PF only: the company's PF
 * switch, a rules dialog that names the statute without pretending it is
 * editable, and the per-employee exclusions. PF is deducted only for employees who carry both a PF account
 * number and a UAN, and only while the switch is on; the owner may still stop
 * PF for any of those employees. TDS is not shown here — the law's slabs are
 * not a company setting.
 */

type SliceOf<T> = { ok: true; data: T } | { ok: false };

export function StatutoryPanel({
  month,
  monthKnown = true,
  members,
  pfRows,
  pfExclusions,
}: {
  /** The company's current salary month: the run resolves a dated row
   *  against that month's first day, not today's calendar day. */
  month: string;
  /** False when the salary-month status failed to load: writes are blocked. */
  monthKnown?: boolean;
  members: SliceOf<MemberRow[]>;
  pfRows: SliceOf<PayrollPfConfigView[]>;
  pfExclusions: SliceOf<PayrollPfExclusionsView>;
}) {
  const action = useActionData<typeof adminPayrollAction>();
  const result =
    action !== undefined && isStatutoryResult(action, "pf-config-save") ? action : null;
  const saving = useNavigation().formData?.get("intent") === "pf-config-save";
  // The switch saves itself; until the store answers, the screen shows the
  // value the owner picked. A refusal drops that preview back to the stored
  // policy — the render-phase reset, not an effect (the house idiom).
  const monthStart = `${month}-01`;
  const policy = pfRows.ok
    ? currentPolicy(pfRows.data, monthStart)
    : { covered: false, effectiveFrom: null };
  const [pending, setPending] = useState<boolean | null>(null);
  const [seenResult, setSeenResult] = useState<typeof result>(null);
  if (result !== seenResult) {
    setSeenResult(result);
    if (result?.state === "error") setPending(null);
  }
  if (pending !== null && policy.covered === pending) setPending(null);
  const covered = pending ?? policy.covered;
  if (!members.ok || !pfRows.ok) {
    return (
      <div className={styles.card}>
        <LoadFailed>We could not load the government deduction settings.</LoadFailed>
      </div>
    );
  }
  return (
    <div className={styles.card} data-pf-off={!covered}>
      <PfSettingsSection
        monthStart={monthStart}
        monthKnown={monthKnown}
        policy={policy}
        covered={covered}
        busy={saving}
        error={result?.state === "error" ? result.message : null}
        onCoveredChange={setPending}
      />
      {covered ? <PfExclusionSection members={members.data} pfExclusions={pfExclusions} /> : null}
    </div>
  );
}

/** The company's PF policy as the newest dated row that governs the salary
 *  month, or the BE's default (nobody deducted) when nothing qualifies. */
function currentPolicy(
  rows: PayrollPfConfigView[],
  monthStart: string,
): {
  covered: boolean;
  effectiveFrom: string | null;
} {
  // The engine resolves a revision against the salary month's first day. A
  // mid-month row is first used by the next month's run, so it is not the
  // policy for this salary month and must not misstate its deduction.
  const latest = rows
    .filter((row) => row.effectiveFrom <= monthStart)
    .sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom))
    .at(-1);
  return {
    covered: latest?.covered ?? false,
    effectiveFrom: latest?.effectiveFrom ?? null,
  };
}

function PfSettingsSection({
  monthStart,
  monthKnown,
  policy,
  covered,
  busy,
  error,
  onCoveredChange,
}: {
  monthStart: string;
  monthKnown: boolean;
  policy: { covered: boolean; effectiveFrom: string | null };
  covered: boolean;
  busy: boolean;
  error: string | null;
  onCoveredChange: (covered: boolean | null) => void;
}) {
  // A switch change is made for this salary month, so it is dated its first
  // day (the same rule ESI uses): an older revision keeps its history instead
  // of being rewritten, and the change actually governs this month's run.
  const effectiveFrom = monthStart;
  const inForceFrom =
    policy.effectiveFrom === null
      ? monthStart
      : (esiEffectiveStart(policy.effectiveFrom) ?? policy.effectiveFrom);
  // The switch is the whole control: it posts its own state, with no Save.
  const submit = useSubmit();
  const save = (next: boolean) => {
    onCoveredChange(next);
    submit(
      { intent: "pf-config-save", effectiveFrom, covered: String(next) },
      { method: "post", preventScrollReset: true },
    );
  };
  const rulesRef = useRef<HTMLDialogElement>(null);
  const gotItRef = useRef<HTMLButtonElement>(null);
  const rulesTitleId = useId();
  return (
    <>
      <header className={styles.cardHead}>
        <div className={styles.headRow}>
          <div className={styles.titleGroup}>
            <h2 className={styles.panelTitle}>PF Deduction</h2>
            <StatuteStateChip enabled={covered} />
          </div>
          <div className={styles.headChips}>
            <button
              type="button"
              className={styles.rulesChip}
              aria-haspopup="dialog"
              onClick={() => {
                const dialog = rulesRef.current;
                if (dialog && !dialog.open) {
                  dialog.showModal();
                  // showModal focuses the close button otherwise; the way out
                  // forward is "Got it".
                  gotItRef.current?.focus();
                }
              }}
            >
              <Info size={16} strokeWidth={2} aria-hidden="true" />
              PF rules
            </button>
            <label className={styles.switch}>
              <input
                type="checkbox"
                checked={covered}
                aria-label="Deduct PF from employees who have a PF account number and a UAN"
                disabled={busy || !monthKnown}
                onChange={(event) => save(event.target.checked)}
              />
              <span className={styles.switchTrack} aria-hidden="true" />
            </label>
          </div>
        </div>
      </header>

      {!monthKnown ? (
        <p className={styles.statusLine} role="status">
          We could not check the current salary month. Reload before changing PF settings.
        </p>
      ) : busy ? (
        <p className={styles.statusLine} role="status">
          Saving…
        </p>
      ) : null}
      {error !== null ? (
        <p className={styles.errorLine} role="alert">
          {error}
        </p>
      ) : null}

      <dialog
        ref={rulesRef}
        className={styles.rulesDialog}
        aria-labelledby={rulesTitleId}
        onClick={(event) => {
          if (event.target === rulesRef.current) rulesRef.current?.close();
        }}
      >
        <div className={styles.rulesHead}>
          <span className={styles.rulesMark} aria-hidden="true">
            <ClipboardCheck size={22} strokeWidth={2} />
          </span>
          <h2 id={rulesTitleId} className={styles.rulesTitle}>
            PF rules and coverage
          </h2>
          <form method="dialog" className={styles.rulesCloseForm}>
            <button type="submit" className={styles.rulesClose} aria-label="Close PF rules">
              <X size={20} strokeWidth={2} aria-hidden="true" />
            </button>
          </form>
        </div>

        <div className={styles.rulesBody}>
          <p className={styles.rulesCallout}>
            <Info size={18} strokeWidth={2} aria-hidden="true" />
            Deduct PF only for employees with a PF account number and a UAN.
          </p>
          <div className={styles.rulesSectionHead}>
            <h3 className={styles.rulesSectionTitle}>PF rules</h3>
            <span className={styles.ratePill}>12% of Basic Salary</span>
          </div>
          <dl className={styles.rulesTable}>
            <div className={styles.rulesRow}>
              <dt className={styles.rulesTerm}>PF deduction</dt>
              <dd className={styles.rulesValue}>12% of Basic Salary</dd>
            </div>
            <div className={styles.rulesRow}>
              <dt className={styles.rulesTerm}>Salary limit</dt>
              <dd className={styles.rulesValue}>As per government rules</dd>
            </div>
            <div className={styles.rulesRow}>
              <dt className={styles.rulesTerm}>Needs a PF account number and a UAN</dt>
              <dd className={styles.rulesValue}>
                <Lock size={16} strokeWidth={2} aria-hidden="true" />
                Both, or no PF is deducted
              </dd>
            </div>
          </dl>

          <h3 className={styles.rulesSectionTitle}>Who pays PF?</h3>
          <dl className={styles.rulesTable}>
            <div className={styles.rulesRow}>
              <dt className={styles.rulesTerm}>Employees covered</dt>
              <dd className={styles.rulesValue}>
                {policy.covered ? "Employees with both numbers, unless stopped below" : "No one"}
              </dd>
            </div>
            <div className={styles.rulesRow}>
              <dt className={styles.rulesTerm}>Starts from</dt>
              <dd className={styles.rulesValue}>{fmtDay(inForceFrom)}</dd>
            </div>
          </dl>

          <p className={styles.rulesNote}>
            {policy.covered
              ? "Employees with both a PF account number and a UAN pay 12% of Basic Salary from the next salary payment, unless you stop PF for them below. Everyone else pays no PF."
              : "Nobody pays PF in the next salary payment, even employees who have a PF account number and a UAN."}
          </p>
        </div>

        <form method="dialog" className={styles.rulesFooter}>
          <button type="submit" className={styles.rulesGotIt} ref={gotItRef}>
            Got it
          </button>
        </form>
      </dialog>
    </>
  );
}

function PfExclusionSection({
  members,
  pfExclusions,
}: {
  members: MemberRow[];
  pfExclusions: SliceOf<PayrollPfExclusionsView>;
}) {
  const action = useActionData<typeof adminPayrollAction>();
  const result =
    action !== undefined && isStatutoryResult(action, "pf-exclusions-save") ? action : null;
  const busy = useNavigation().formData?.get("intent") === "pf-exclusions-save";
  const callerId = useCallerId();
  const roster = payRoster(members, callerId, (status) => status === "active");
  const excluded = new Set(pfExclusions.ok ? pfExclusions.data.membershipIds : []);
  // Only people with both numbers are deducted by default, so only they can be
  // stopped. Everyone else is locked off — the run engine never deducts them.
  const configured = new Set(pfExclusions.ok ? pfExclusions.data.configuredMembershipIds : []);
  const missingPfAccount = new Set(
    pfExclusions.ok ? pfExclusions.data.missingPfAccountMembershipIds : [],
  );
  const missingUan = new Set(pfExclusions.ok ? pfExclusions.data.missingUanMembershipIds : []);
  const missingBoth = new Set(pfExclusions.ok ? pfExclusions.data.missingBothMembershipIds : []);
  const isLocked = (row: MemberRow) => !configured.has(row.membershipId);
  // A caller who may not pay-edit this employee cannot change their PF; the
  // old picker disabled the row with the same reason.
  const isBlocked = (row: MemberRow) => row.canEditPay === false;
  // Say exactly what is missing; the fallback covers an older payload that
  // predates the split (everyone without both numbers still locks).
  const missingNote = (row: MemberRow): string => {
    if (missingBoth.has(row.membershipId)) return "Missing PF account number or UAN";
    if (missingPfAccount.has(row.membershipId)) return "Missing PF account number";
    if (missingUan.has(row.membershipId)) return "Missing UAN";
    return "Missing PF details";
  };
  // "Right now" means the same set the modal can switch.
  const count = pfExclusions.ok
    ? roster.filter((row) => configured.has(row.membershipId) && excluded.has(row.membershipId))
        .length
    : null;

  const dialogRef = useRef<HTMLDialogElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const titleId = useId();
  const ledeId = useId();
  const sectionTitleId = useId();
  // Close once on the success it just received; a refusal keeps the roster
  // and the owner's toggles on screen (the render-phase reset idiom).
  const closedForRef = useRef<unknown>(null);
  // Drafts exist only while choosing; opening rebuilds them from the store.
  const [drafts, setDrafts] = useState<Record<string, boolean> | null>(null);
  const [query, setQuery] = useState("");
  const [scope, setScope] = useState<RosterScope>("all");

  // A stale exclusion left on someone without both numbers is not a stop:
  // they are never deducted anyway, so the row reads as covered.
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
  // Only rows the modal actually seeded: a revalidation can add a roster row
  // while the dialog is open, and that row is not the owner's to post.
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
      scope === "all" || (scope === "both" ? configured.has(row.membershipId) : isLocked(row));
    if (!inScope) return false;
    if (needle === "") return true;
    return `${row.name ?? ""} ${row.employeeCode}`.toLowerCase().includes(needle);
  });

  return (
    <section className={styles.exclusionSection} aria-labelledby={sectionTitleId}>
      <div className={styles.exclusionHead}>
        <h3 id={sectionTitleId} className={styles.sectionTitle}>
          Exclusions
        </h3>
        <p className={styles.exclusionLine}>Employees excluded from PF deduction</p>
        {pfExclusions.ok ? (
          <span className={styles.countPill}>
            <strong className={styles.countValue}>{count}</strong> excluded
          </span>
        ) : null}
        {pfExclusions.ok ? (
          <button type="button" className={styles.manageButton} onClick={open} disabled={busy}>
            <Users size={16} strokeWidth={2} aria-hidden="true" />
            Manage exclusions
          </button>
        ) : null}
      </div>

      {pfExclusions.ok ? null : <LoadFailed>We could not load the PF exclusions.</LoadFailed>}

      <dialog
        ref={dialogRef}
        className={styles.exclusionDialog}
        aria-labelledby={titleId}
        aria-describedby={ledeId}
        onClick={(event) => {
          if (event.target === dialogRef.current) dialogRef.current?.close();
        }}
      >
        <div className={styles.exclusionDialogHead}>
          <div>
            <h2 id={titleId} className={styles.exclusionDialogTitle}>
              Employees not covered by PF
            </h2>
            <p id={ledeId} className={styles.exclusionDialogLede}>
              Turn on the employees who should not pay PF. Employees missing a PF account number or
              a UAN stay locked, because PF never applies to them.
            </p>
          </div>
          <button
            type="button"
            className={styles.rulesClose}
            aria-label="Close employee list"
            onClick={() => dialogRef.current?.close()}
          >
            <X size={20} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>

        <div className={styles.exclusionToolbar}>
          <label className={styles.searchField}>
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
          <div className={styles.scopeFilter} role="group" aria-label="Show employees">
            {ROSTER_SCOPES.map((option) => (
              <button
                key={option.value}
                type="button"
                className={scope === option.value ? styles.scopeChipActive : styles.scopeChip}
                aria-pressed={scope === option.value}
                onClick={() => setScope(option.value)}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        {shown.length === 0 ? (
          <div className={styles.rosterEmpty}>
            <EmptyState
              art="list"
              headingLevel={3}
              title={emptyTitle(needle, scope)}
              description={emptyDescription(needle, scope)}
            />
          </div>
        ) : (
          <ul className={styles.rosterList}>
            {shown.map((row) => {
              const lockedNow = isLocked(row);
              const blockedNow = !lockedNow && isBlocked(row);
              const note = lockedNow ? missingNote(row) : blockedNow ? PAY_BLOCKED_REASON : null;
              return (
                <li key={row.userId} className={styles.rosterRow} data-locked={lockedNow}>
                  <span className={styles.rosterAvatar} aria-hidden="true">
                    {initialsOf(row.name)}
                  </span>
                  <Link
                    className={styles.rosterWho}
                    to={`/admin/company/employees/${row.userId}?tab=master`}
                    aria-label={`View ${row.name ?? "this employee"}`}
                  >
                    <strong className={styles.rosterName}>{row.name ?? "No name"}</strong>
                    <small className={styles.rosterCode}>{row.employeeCode}</small>
                  </Link>
                  <span className={styles.rosterAction}>
                    {note !== null ? (
                      <small className={styles.lockedNote}>
                        <Lock
                          size={12}
                          strokeWidth={2}
                          className={styles.lockGlyph}
                          aria-hidden="true"
                        />
                        {note}
                      </small>
                    ) : null}
                    {lockedNow || blockedNow ? null : (
                      <span className={styles.rosterMeaning} data-excluded={draftOf(row)}>
                        {draftOf(row) ? "Does not pay PF" : "Pays PF"}
                      </span>
                    )}
                    <label className={styles.rowSwitch} data-locked={lockedNow || blockedNow}>
                      <input
                        type="checkbox"
                        checked={lockedNow ? false : draftOf(row)}
                        disabled={lockedNow || blockedNow}
                        aria-label={
                          lockedNow
                            ? `${row.name ?? "This employee"} does not pay PF — ${note ?? "Missing PF details"}`
                            : blockedNow
                              ? `Cannot change PF for ${row.name ?? "this employee"} — ${PAY_BLOCKED_REASON}`
                              : `Do not deduct PF from ${row.name ?? "this employee"}`
                        }
                        onChange={(event) =>
                          setDrafts(
                            drafts === null
                              ? null
                              : { ...drafts, [row.userId]: event.target.checked },
                          )
                        }
                      />
                      <span className={styles.switchTrack} aria-hidden="true" />
                    </label>
                  </span>
                </li>
              );
            })}
          </ul>
        )}

        {result?.state === "error" ? (
          <p className={styles.dialogError} role="alert">
            {result.message}
          </p>
        ) : null}

        <Form method="post" className={styles.exclusionForm}>
          <input type="hidden" name="intent" value="pf-exclusions-save" />
          {changes.map((row) => (
            <input
              key={row.userId}
              type="hidden"
              name="change"
              value={`${row.userId}:${drafts?.[row.userId] ?? false}`}
            />
          ))}
          <div className={styles.exclusionDialogFooter}>
            <span className={styles.toolbarCount}>{draftCount} excluded after saving</span>
            <div className={styles.dialogActions}>
              <button
                type="button"
                className={styles.cancelButton}
                onClick={() => dialogRef.current?.close()}
              >
                Cancel
              </button>
              <button
                type="submit"
                className={styles.saveButton}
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

/** Up to two initials for the roster row's art; a nameless row gets "?". */
function initialsOf(name: string | null): string {
  const initials =
    name === null
      ? ""
      : name
          .trim()
          .split(/\s+/)
          .filter((part) => part !== "")
          .slice(0, 2)
          .map((part) => part[0]?.toUpperCase() ?? "")
          .join("");
  return initials === "" ? "?" : initials;
}

/** The roster's empty states, one honest line each: a filtered miss, a
 *  category with nobody in it, or a company with no pay roster yet. */
function emptyTitle(needle: string, scope: RosterScope): string {
  if (needle !== "") return "No one matches";
  if (scope === "both") return "No employee has both numbers";
  if (scope === "missing") return "Everyone has both numbers";
  return "No one on the pay roster yet";
}

function emptyDescription(needle: string, scope: RosterScope): string {
  if (needle !== "") return "Try a different name or employee code.";
  if (scope === "both")
    return "Add a PF account number and a UAN in an employee's profile to include them here.";
  if (scope === "missing") return "PF can apply to every employee on the pay roster.";
  return "Employees appear here once they are active on payroll.";
}

/** The modal's view filter. Only people with both numbers can be stopped, so
 *  the split is by whether PF can ever apply to them — not by their numbers. */
type RosterScope = "all" | "both" | "missing";

const ROSTER_SCOPES: ReadonlyArray<{ value: RosterScope; label: string }> = [
  { value: "all", label: "All" },
  { value: "both", label: "With PF details" },
  { value: "missing", label: "Missing PF details" },
];

type StatutoryResult =
  { kind: string; state: "done" } | { kind: string; state: "error"; message: string };

function isStatutoryResult(data: unknown, kind: string): data is StatutoryResult {
  if (typeof data !== "object" || data === null) return false;
  return (data as { kind?: unknown }).kind === kind;
}
