// eslint-disable-next-line no-restricted-imports -- the effect syncs the dialog lock (Esc/backdrop hold) while the save posts; no server reads here
import { useEffect, useId, useRef, useState } from "react";
import { useFetcher } from "react-router";
import { Search, TriangleAlert, X } from "lucide-react";
import type { adminPayrollAction } from "../../payrollAction";
import { payOption, payRoster, useCallerId } from "../../payPickers";
import { fmtMoney, fmtMonthHead, normalizeMoney } from "../../payrollFormat";
import type { MemberRow } from "../../companyApi";
import type { RunOverrideRowView } from "../../payrollRunApi";
import type { Slice } from "../../slice";
import {
  PAYROLL_OVERRIDE_RESOURCE_PATH,
  type PayrollOverrideLookup,
} from "../../payrollOverrideResource";
import { InfoTip } from "./InfoTip";
import { Dropdown } from "../Dropdown";
import { pushToast } from "../../../../components/ui/toastStore";
import { Spinner } from "../../../../components/ui/Spinner";
import { TextInput } from "../../../../components/ui/TextInput";
import dialogStyles from "../JobSettingsDialog.module.css";
import { DeductionsArt } from "./DeductionsArt";
import { initialsOf } from "./esiExclusionCopy";
import tipStyles from "./InfoTip.module.css";
import styles from "./OverrideDialog.module.css";

/**
 * The statutory override control (the run card's quiet action): set one
 * employee's PF-employee or ESI/TDS amount for one month, over the engine's
 * computed figure. The employer-liability acknowledgment is the BE's
 * contract — the checkbox must be ticked before the save enables, and the
 * BE refuses again with its own copy if it arrives false. The amount is
 * digits-only money text; the employee rides the URL path (user id).
 *
 * The dialog itself is exported so the month card's own "Deductions" button
 * can open it without the owner leaving the Runs tab: one dialog, two doors.
 * `open` is controlled; every open remounts the form, so a closed dialog
 * never keeps a half-typed amount.
 */
export function OverrideDialog({
  month,
  members,
  overrides,
  open,
  onClose,
}: {
  month: string;
  members: MemberRow[];
  /** The month's existing overrides, shown so the owner can see (and clear)
   *  what is already changed before adding another. */
  overrides: Slice<RunOverrideRowView[]>;
  open: boolean;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [openCount, setOpenCount] = useState(0);
  // Mid-send the dialog locks (CAP-5): a backdrop click or Esc cannot dismiss
  // it while the override posts — an accidental dismissal could leave the
  // person unsure whether the statutory amount was saved.
  const [locked, setLocked] = useState(false);
  const callerId = useCallerId();
  const roster = payRoster(members, callerId, (s) => s === "active");
  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog === null) return;
    if (open) {
      setOpenCount((count) => count + 1);
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);
  return (
    <dialog
      ref={dialogRef}
      className={`${dialogStyles.dialog} ${styles.wideDialog}`}
      aria-label="Modify deductions"
      onClose={onClose}
      onCancel={(event) => {
        if (locked) event.preventDefault();
      }}
      onClick={(event) => {
        if (event.target === dialogRef.current && !locked) dialogRef.current?.close();
      }}
    >
      {openCount > 0 ? (
        <OverrideForm
          key={openCount}
          month={month}
          roster={roster}
          overrides={overrides}
          close={() => dialogRef.current?.close()}
          setLocked={setLocked}
        />
      ) : null}
    </dialog>
  );
}

/** The Deductions tab's card trigger: the same dialog behind a quiet button. */
export function OverrideControl({
  month,
  members,
  overrides,
}: {
  month: string;
  members: MemberRow[];
  overrides: Slice<RunOverrideRowView[]>;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className={styles.controlButton}
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
      >
        Modify deductions
      </button>
      <OverrideDialog
        month={month}
        members={members}
        overrides={overrides}
        open={open}
        onClose={() => setOpen(false)}
      />
    </>
  );
}

/** One "use the calculated amount" action per existing override. Its own
 *  fetcher: the dialog's main form must not submit, and the page's action
 *  revalidates the loader so the row disappears when the BE confirms. */
function ClearOverride({
  month,
  userId,
  field,
  employeeName,
}: {
  month: string;
  userId: string;
  field: RunOverrideRowView["field"];
  employeeName: string;
}) {
  const fetcher = useFetcher<typeof adminPayrollAction>();
  const confirmRef = useRef<HTMLDialogElement>(null);
  const busy = fetcher.state !== "idle";
  const error =
    fetcher.data !== undefined && fetcher.data.state === "error" ? fetcher.data.message : null;
  const reset = (): void => {
    confirmRef.current?.close();
    fetcher.submit({ intent: "override-clear", month, userId, field }, { method: "post" });
  };
  return (
    <>
      <span className={styles.clearWrap}>
        <button
          type="button"
          className={styles.clearButton}
          disabled={busy}
          aria-label={`Reset ${FIELD_WORDS[field]} for ${employeeName} to the calculated amount`}
          onClick={() => confirmRef.current?.showModal()}
        >
          {busy ? "Resetting…" : "Reset"}
        </button>
        {error !== null ? (
          <span className={styles.clearError} role="alert">
            {error}
          </span>
        ) : null}
      </span>
      {/* A reset is not silent: the popup names whose amount changes and for
          which month, then the owner confirms. */}
      <dialog
        ref={confirmRef}
        className={`${dialogStyles.dialog} ${styles.confirm}`}
        aria-label={`Reset ${FIELD_WORDS[field]} for ${employeeName}`}
        // The inner sheet's close must not reach the outer dialog's onClose:
        // React bubbles it to the ancestor handler, which would dismiss the
        // whole form after a confirmed reset.
        onClose={(event) => event.stopPropagation()}
      >
        <h4 className={styles.confirmTitle}>Reset this deduction?</h4>
        <p className={styles.confirmBody}>
          {FIELD_WORDS[field]} for {employeeName} goes back to the calculated amount for{" "}
          {fmtMonthHead(month)}. Other months and other employees do not change.
        </p>
        <div className={styles.confirmFoot}>
          <button
            type="button"
            className={styles.cancel}
            onClick={() => confirmRef.current?.close()}
          >
            Cancel
          </button>
          <button
            type="button"
            className={`${styles.save} ${styles.danger}`}
            disabled={busy}
            onClick={reset}
          >
            {busy ? <Spinner size={13} /> : null}
            {busy ? "Resetting…" : "Yes, reset"}
          </button>
        </div>
      </dialog>
    </>
  );
}

/** The header's outline button: one confirmation clears every change the
 *  list is showing, then the toast says the month is back to the rule. */
function ResetAll({ month, rows }: { month: string; rows: RunOverrideRowView[] }) {
  const fetcher = useFetcher<typeof adminPayrollAction>();
  const confirmRef = useRef<HTMLDialogElement>(null);
  const busy = fetcher.state !== "idle";
  const resettable = rows.filter((row) => row.userId !== null);
  const label = fmtMonthHead(month);
  const result =
    fetcher.data !== undefined && typeof fetcher.data === "object" && "kind" in fetcher.data
      ? (fetcher.data as { kind: string; state: string; message?: string })
      : null;
  const announced = useRef<unknown>(null);
  useEffect(() => {
    if (result === null || fetcher.data === announced.current) return;
    announced.current = fetcher.data;
    if (result.kind !== "override-clear-all") return;
    if (result.state === "done") {
      pushToast(`All changes removed for ${label}.`, "success");
    } else {
      pushToast(result.message ?? "We could not remove the changes.", "error");
    }
  }, [result, fetcher.data, label]);
  const reset = (): void => {
    confirmRef.current?.close();
    fetcher.submit(
      {
        intent: "override-clear-all",
        month,
        rows: JSON.stringify(resettable.map((row) => ({ userId: row.userId, field: row.field }))),
      },
      { method: "post" },
    );
  };
  return (
    <>
      {resettable.length > 0 ? (
        <button
          type="button"
          className={styles.resetAll}
          disabled={busy}
          onClick={() => confirmRef.current?.showModal()}
        >
          {busy ? "Resetting…" : "Reset all"}
        </button>
      ) : null}
      <dialog
        ref={confirmRef}
        className={`${dialogStyles.dialog} ${styles.confirm}`}
        aria-label={`Reset all changes for ${label}`}
        // Also nested in the form's dialog: its close must not dismiss that one.
        onClose={(event) => event.stopPropagation()}
      >
        <h4 className={styles.confirmTitle}>Reset all changes?</h4>
        <p className={styles.confirmBody}>
          All {resettable.length} changes for {label} go back to the calculated amounts. Other
          months do not change.
        </p>
        <div className={styles.confirmFoot}>
          <button
            type="button"
            className={styles.cancel}
            onClick={() => confirmRef.current?.close()}
          >
            Cancel
          </button>
          <button
            type="button"
            className={`${styles.save} ${styles.danger}`}
            disabled={busy}
            onClick={reset}
          >
            {busy ? <Spinner size={13} /> : null}
            {busy ? "Resetting…" : "Yes, reset all"}
          </button>
        </div>
      </dialog>
    </>
  );
}

/** The three amount names as a toast sentence starts. */
const SENTENCE_FIELD_WORDS: Record<RunOverrideRowView["field"], string> = {
  pf_employee: "PF",
  esi_employee: "ESI",
  tds: "Income tax",
};

const FIELD_WORDS: Record<RunOverrideRowView["field"], string> = {
  pf_employee: "PF (employee)",
  esi_employee: "ESI (employee)",
  tds: "Income tax (TDS)",
};

function OverrideForm({
  month,
  roster,
  overrides,
  close,
  setLocked,
}: {
  month: string;
  roster: MemberRow[];
  overrides: Slice<RunOverrideRowView[]>;
  close: () => void;
  setLocked: (locked: boolean) => void;
}) {
  const fetcher = useFetcher<typeof adminPayrollAction>();
  const titleId = useId();
  const [userId, setUserId] = useState("");
  const [field, setField] = useState<"pf_employee" | "esi_employee" | "tds">("pf_employee");
  const [amount, setAmount] = useState("");
  const [acknowledged, setAcknowledged] = useState(false);
  // The change list's own filter: with a dozen employees changed this month,
  // the owner finds one by name or employee code instead of reading rows.
  const [query, setQuery] = useState("");
  // What is actually stored for this employee + amount type right now: the
  // page's month list can be stale after another tab changes it, and the
  // owner must see the real amount before saving.
  const lookup = useFetcher<PayrollOverrideLookup>();
  // Bumped after a successful save so the check line re-reads the amount
  // even if the page has not revalidated yet.
  const [savedTick, setSavedTick] = useState(0);
  // `fetcher.load` is stable; the fetcher object is not. Depending on the
  // object would re-run this on every state change — an endless re-check.
  const { load } = lookup;
  useEffect(() => {
    if (userId === "") return;
    const params = new URLSearchParams({ userId, month, field });
    void load(`${PAYROLL_OVERRIDE_RESOURCE_PATH}?${params.toString()}`).catch(() => {});
  }, [load, userId, field, month, overrides, savedTick]);
  const selected = roster.find((member) => member.userId === userId) ?? null;
  const selectedName = selected?.name?.trim() || "this employee";
  const busy = fetcher.state !== "idle";
  // The dialog's dismissals (backdrop, Esc) hold while the save posts; the
  // unmount cleanup releases the lock when the form remounts per open.
  useEffect(() => {
    setLocked(busy);
    return () => setLocked(false);
  }, [busy, setLocked]);
  const result =
    fetcher.data !== undefined && typeof fetcher.data === "object" && "kind" in fetcher.data
      ? (fetcher.data as { kind: string; state: string; message?: string })
      : null;
  // Each response speaks once — through the toast — and the form stays open.
  const announced = useRef<unknown>(null);
  useEffect(() => {
    if (result === null || fetcher.data === announced.current) return;
    announced.current = fetcher.data;
    if (result.state === "done") {
      pushToast(
        `${SENTENCE_FIELD_WORDS[field]} amount saved for ${fmtMonthHead(month)}.`,
        "success",
      );
      setAcknowledged(false);
      setSavedTick((tick) => tick + 1);
    } else {
      pushToast(result.message ?? "We could not save the amount.", "error");
    }
  }, [result, fetcher.data, field, month]);
  const amountValue = normalizeMoney(amount);
  // No standing helper line at rest, but a typed amount the field cannot use
  // says why — Save is disabled, and a disabled control names its reason.
  const amountMalformed = amount.trim() !== "" && amountValue === null;
  const ready = userId !== "" && amountValue !== null && acknowledged;
  const needle = query.trim().toLowerCase();
  const changedRows = overrides.ok
    ? overrides.data.filter(
        (row) =>
          needle === "" ||
          row.employeeName.toLowerCase().includes(needle) ||
          (row.employeeCode ?? "").toLowerCase().includes(needle),
      )
    : [];
  return (
    <fetcher.Form method="post" className={styles.sheet}>
      <input type="hidden" name="intent" value="override-set" />
      <input type="hidden" name="month" value={month} />
      <input type="hidden" name="userId" value={userId} />
      <input type="hidden" name="field" value={field} />
      <input type="hidden" name="amount" value={amountValue ?? ""} />
      <input type="hidden" name="acknowledgedLiability" value={String(acknowledged)} />
      <div className={styles.head}>
        <span className={styles.headArt} aria-hidden="true">
          <DeductionsArt />
        </span>
        <div className={styles.headText}>
          <div className={styles.titleRow}>
            <h3 id={titleId} className={styles.title}>
              Modify deductions – {fmtMonthHead(month)}
            </h3>
            <InfoTip
              wide
              label="What does changing a deduction do?"
              title="One deduction, one month"
            >
              <div className={tipStyles.tipArt}>
                <span className={tipStyles.tipArtTile} aria-hidden="true">
                  <DeductionsArt size={30} />
                </span>
                <p className={tipStyles.tipLead}>
                  <b>One employee · one amount · one month.</b> Everyone else&rsquo;s pay is
                  untouched.
                </p>
              </div>
              <p>
                Salary calculation normally works out PF, ESI and income tax (TDS) from the company
                rules. This dialog replaces <b>one</b> of those amounts for <b>one employee</b> for{" "}
                <b>one month only</b>.
              </p>
              <table className={tipStyles.table}>
                <caption className={tipStyles.caption}>Example</caption>
                <thead>
                  <tr>
                    <th>Ravi&rsquo;s PF</th>
                    <th>Amount used</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>November 2026</td>
                    <td>
                      <span className={tipStyles.wait}>₹1,200</span> your amount
                    </td>
                  </tr>
                  <tr>
                    <td>December 2026</td>
                    <td>
                      <span className={tipStyles.neutral}>₹1,800</span> calculated
                    </td>
                  </tr>
                </tbody>
              </table>
              <p>
                <b>What never changes:</b> his salary structure, the company PF rule, or any other
                employee.
              </p>
              <p>
                <b>Why the checkbox:</b> if the amount differs from what the government requires,
                the company pays the difference. So we ask you to tick the box before saving.
              </p>
              <small>
                Change your mind before the month is locked? Use &ldquo;Reset&rdquo; in the list
                below.
              </small>
            </InfoTip>
          </div>
          <p className={styles.subtitle}>
            Change one employee&rsquo;s deduction for {fmtMonthHead(month)}.
          </p>
        </div>
        <button
          type="button"
          className={styles.close}
          aria-label="Close"
          onClick={close}
          disabled={busy}
        >
          <X size={20} aria-hidden="true" />
        </button>
      </div>
      <div className={styles.body}>
        {busy ? (
          <p className={styles.saving} role="status" aria-live="polite">
            <Spinner size={13} />
            <span>Saving the new amount…</span>
          </p>
        ) : null}
        <div className={styles.warning} role="note">
          <TriangleAlert size={15} className={styles.warningIcon} aria-hidden="true" />
          <p>The next calculation will use the amount you enter, not the calculated one.</p>
        </div>
        <Dropdown
          label="Employee"
          variant="floating"
          controlWidth="full"
          placeholder="Select employee..."
          options={roster.map((m) => payOption(m, m.userId))}
          value={userId}
          onChange={setUserId}
        />
        <Dropdown
          label="Which amount do you want to change?"
          variant="floating"
          controlWidth="full"
          placeholder="Select amount..."
          searchPlaceholder="Search amounts…"
          options={[
            { value: "pf_employee", label: "PF – Employee's Share" },
            { value: "esi_employee", label: "ESI – Employee's Share" },
            { value: "tds", label: "Income Tax (TDS)" },
          ]}
          value={field}
          onChange={(next) =>
            setField(
              next === "tds" ? "tds" : next === "esi_employee" ? "esi_employee" : "pf_employee",
            )
          }
        />
        <TextInput
          id={`${titleId}-amount`}
          label="Amount per month"
          variant="floating"
          inputMode="decimal"
          value={amount}
          onChange={(value) => setAmount(value.replace(/[^\d.]/g, ""))}
          maxLength={16}
          prefix={<span className={styles.rupee}>₹</span>}
          error={amountMalformed ? "Enter an amount with up to 2 decimal places." : undefined}
        />
        {userId !== "" ? (
          <div className={styles.lookup}>
            <span className={styles.lookupLine} role="status" aria-live="polite">
              {lookup.state === "loading" ||
              (lookup.state === "idle" && lookup.data === undefined) ? (
                <>
                  <Spinner size={12} />
                  <span>Checking the saved amount…</span>
                </>
              ) : lookup.data === undefined || lookup.data.state === "error" ? (
                <span className={styles.lookupError}>We could not check the saved amount.</span>
              ) : lookup.data.override === null ? (
                <span>
                  No change saved — the calculated amount is used for {fmtMonthHead(month)}.
                </span>
              ) : (
                <>
                  <span>
                    Saved: <b>{fmtMoney(lookup.data.override.amount)}</b> for {fmtMonthHead(month)}.
                  </span>
                  <ClearOverride
                    month={month}
                    userId={userId}
                    field={field}
                    employeeName={selectedName}
                  />
                </>
              )}
            </span>
          </div>
        ) : null}
        <section className={styles.existing} aria-labelledby={`${titleId}-existing`}>
          <div className={styles.existingHead}>
            <h4 id={`${titleId}-existing`} className={styles.existingTitle}>
              Already changed for {fmtMonthHead(month)}
            </h4>
            {overrides.ok ? (
              <>
                {overrides.data.length > 0 ? (
                  <span className={styles.existingCount}>
                    {overrides.data.length} {overrides.data.length === 1 ? "override" : "overrides"}
                  </span>
                ) : null}
                {overrides.data.length > 0 ? (
                  <label className={styles.existingSearch}>
                    <Search size={14} aria-hidden="true" className={styles.existingSearchIcon} />
                    <input
                      type="search"
                      className={styles.existingSearchInput}
                      placeholder="Search by name or code"
                      aria-label="Search the employees changed this month"
                      value={query}
                      onChange={(event) => setQuery(event.target.value)}
                    />
                  </label>
                ) : null}
                <ResetAll month={month} rows={overrides.data} />
              </>
            ) : null}
          </div>
          {overrides.ok ? (
            overrides.data.length === 0 ? (
              <p className={styles.existingNote}>
                Nothing changed this month — every amount follows the company rule.
              </p>
            ) : changedRows.length === 0 ? (
              <p className={styles.existingNote}>
                No employee matches “{query.trim()}”. Try another name or code.
              </p>
            ) : (
              <ul className={styles.existingList}>
                {changedRows.map((row) => (
                  <li
                    key={`${row.userId ?? row.employeeName}:${row.field}`}
                    className={styles.existingRow}
                  >
                    <span className={styles.existingAvatar} aria-hidden="true">
                      {initialsOf(row.employeeName)}
                    </span>
                    <span className={styles.existingWho}>
                      <span className={styles.existingName}>{row.employeeName}</span>
                      {row.employeeCode !== null ? (
                        <span className={styles.existingCode}>{row.employeeCode}</span>
                      ) : null}
                    </span>
                    <span className={styles.existingChip}>{FIELD_WORDS[row.field]}</span>
                    <span className={styles.existingAmount}>{fmtMoney(row.amount)}</span>
                    <span className={styles.existingAction}>
                      {row.userId !== null ? (
                        <ClearOverride
                          month={month}
                          userId={row.userId}
                          field={row.field}
                          employeeName={row.employeeName}
                        />
                      ) : null}
                    </span>
                  </li>
                ))}
              </ul>
            )
          ) : (
            <p className={styles.existingNote} role="status">
              We could not load what has been changed this month. Close this box and try again.
            </p>
          )}
        </section>
      </div>
      <div className={styles.foot}>
        <label className={styles.ackFoot}>
          <input
            type="checkbox"
            checked={acknowledged}
            onChange={(event) => setAcknowledged(event.target.checked)}
          />
          <span className={styles.ackFootText}>
            I understand the company must make up any difference from the government amount.
          </span>
        </label>
        <div className={styles.footActions}>
          <button type="button" className={styles.cancel} onClick={close} disabled={busy}>
            Cancel
          </button>
          <button
            type="submit"
            className={styles.save}
            disabled={busy || !ready}
            aria-busy={busy ? true : undefined}
          >
            {busy ? <Spinner size={13} /> : null}
            {busy ? "Saving…" : "Save changes"}
          </button>
        </div>
      </div>
    </fetcher.Form>
  );
}
