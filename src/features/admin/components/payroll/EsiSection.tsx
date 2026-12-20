import { ClipboardCheck, Info, X } from "lucide-react";
import { useActionData, useNavigation, useSubmit } from "react-router";
import { useId, useRef, useState } from "react";
import type { adminPayrollAction } from "../../payrollAction";
import { fmtMoney } from "../../payrollFormat";
import { fmtDay } from "../../format";
import {
  ESI_ROUNDING_WORDS,
  ESI_WAGE_BASE_WORDS,
  esiBodyFromValues,
  esiEffectiveStart,
  esiPolicyForMonth,
  fmtRate,
} from "../../esiForm";
import type { PayrollEsiConfigListView, PayrollEsiExclusionsView } from "../../payrollViews";
import type { MemberRow } from "../../companyApi";
import styles from "./EsiSection.module.css";
import panel from "./StatutoryPanel.module.css";
import { EsiExclusionSection } from "./EsiExclusionSection";
import { EsiRulesForm } from "./EsiRulesForm";
import { StatuteStateChip } from "./StatuteStateChip";
import { LoadFailed } from "../LoadFailed";

/**
 * The ESI half of the Deductions tab's statutory section: the company
 * switch, the dated
 * rules in force (rates, ceiling, daily-wage exemption, rounding, wage base)
 * with the government figures one dialog away, and the per-employee
 * exclusions. ESI is deducted only from employees who have an ESI number, are
 * within the ceiling and are not excluded; coverage is checked fresh every
 * month. The rules editor itself lives in EsiRulesForm.
 */

type SliceOf<T> = { ok: true; data: T } | { ok: false };

export function EsiSection({
  month,
  monthKnown = true,
  members,
  esiConfig,
  esiExclusions,
}: {
  /** The company's current salary month: the run resolves a dated row
   *  against that month's first day, not today's calendar day. */
  month: string;
  /** False when the salary-month status failed to load: writes are blocked. */
  monthKnown?: boolean;
  members: SliceOf<MemberRow[]>;
  esiConfig: SliceOf<PayrollEsiConfigListView>;
  esiExclusions: SliceOf<PayrollEsiExclusionsView>;
}) {
  const action = useActionData<typeof adminPayrollAction>();
  const result = action !== undefined && isKind(action, "esi-config-save") ? action : null;
  const saving = useNavigation().formData?.get("intent") === "esi-config-save";
  const submit = useSubmit();
  const [pending, setPending] = useState<boolean | null>(null);
  const [seenResult, setSeenResult] = useState<typeof result>(null);
  const rulesRef = useRef<HTMLDialogElement>(null);
  const rulesTitleId = useId();
  const [openCount, setOpenCount] = useState(0);
  const [rulesBusy, setRulesBusy] = useState(false);

  if (result !== seenResult) {
    setSeenResult(result);
    if (result?.state === "error") setPending(null);
  }
  if (!members.ok || !esiConfig.ok) {
    return (
      <div className={styles.card}>
        <LoadFailed>We could not load the ESI settings.</LoadFailed>
      </div>
    );
  }
  const { rows, defaults } = esiConfig.data;
  // The engine resolves a revision against the salary month's first day, so
  // that is the honest "in force" line — today's date would call a mid-month
  // row current while the run still applies the previous one.
  const monthStart = `${month}-01`;
  const current = esiPolicyForMonth(rows, monthStart);
  // The first revision still to come: what "scheduled" means everywhere.
  const nextChange =
    rows
      .filter((row) => row.effectiveFrom > monthStart)
      .sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom))
      .at(0) ?? null;
  // What the card and the dialog show: the in-force revision, else the next
  // scheduled one (labelled as scheduled), else the government defaults.
  const values = current ?? nextChange ?? defaults;
  // What the switch saves: never a future revision's figures, which would
  // apply early if the switch borrowed them.
  const switchBase = current ?? defaults;
  // The switch is a change made now, so it dates this month's start: an
  // older revision keeps its history instead of being rewritten.
  const effectiveFrom = monthStart;
  const coveredStored = current?.covered ?? false;
  if (pending !== null && coveredStored === pending) setPending(null);
  const covered = pending ?? coveredStored;
  const error = result?.state === "error" ? result.message : null;
  // A stored day means "the first salary month whose first day is on or after
  // it". Rows saved before that rule was enforced can carry a mid-month day,
  // so the screen names the month the run actually applies.
  const appliedFrom = (day: string): string => esiEffectiveStart(day) ?? day;

  const save = (next: boolean): void => {
    setPending(next);
    const body = esiBodyFromValues(switchBase, next, effectiveFrom);
    submit(
      {
        intent: "esi-config-save",
        ...Object.fromEntries(Object.entries(body).map(([key, value]) => [key, String(value)])),
      },
      { method: "post", preventScrollReset: true },
    );
  };

  return (
    <div className={styles.card} data-esi-off={!covered}>
      <header className={styles.cardHead}>
        <div className={styles.headRow}>
          <div className={styles.titleGroup}>
            <h2 className={styles.panelTitle}>ESI Deduction</h2>
            <StatuteStateChip enabled={covered} />
          </div>
          <div className={styles.headChips}>
            <button
              type="button"
              className={styles.rulesChip}
              aria-haspopup="dialog"
              onClick={() => {
                setOpenCount((count) => count + 1);
                rulesRef.current?.showModal();
              }}
            >
              <Info size={16} strokeWidth={2} aria-hidden="true" />
              ESI rules
            </button>
            <label className={styles.switch}>
              <input
                type="checkbox"
                checked={covered}
                aria-label="Deduct ESI from employees who have an ESI number and are covered"
                disabled={saving || !monthKnown}
                onChange={(event) => save(event.target.checked)}
              />
              <span className={styles.switchTrack} aria-hidden="true" />
            </label>
          </div>
        </div>
      </header>

      {!monthKnown ? (
        <p className={styles.statusLine} role="status">
          We could not check the current salary month. Reload before changing ESI settings.
        </p>
      ) : saving ? (
        <p className={styles.statusLine} role="status">
          Saving…
        </p>
      ) : null}
      {error !== null ? (
        <p className={styles.errorLine} role="alert">
          {error}
        </p>
      ) : null}

      {covered ? (
        <>
          <dl className={styles.rulesGrid}>
            <RuleRow term="Employee share" value={fmtRate(values.employeeRate)} />
            <RuleRow term="Employer share" value={fmtRate(values.employerRate)} />
            <RuleRow term="Wage ceiling" value={`${fmtMoney(values.wageCeiling)} a month`} />
            <RuleRow
              term="Daily-wage exemption"
              value={`${fmtMoney(values.dailyWageExemption)} a day`}
            />
            <RuleRow term="Rounding" value={ESI_ROUNDING_WORDS[values.rounding]} />
            <RuleRow term="Wage base" value={ESI_WAGE_BASE_WORDS[values.wageBase]} />
            <RuleRow
              term="Applies from"
              value={
                current !== null
                  ? `In force from ${fmtDay(appliedFrom(current.effectiveFrom))}`
                  : "Not applied yet"
              }
            />
          </dl>
          <p className={styles.note}>
            Employees with an ESI number and a monthly wage within the ceiling pay ESI, unless you
            exclude them. We check coverage every month.
          </p>
          {nextChange === null ? null : (
            <p className={styles.note}>
              New rules start from {fmtDay(appliedFrom(nextChange.effectiveFrom))}.
            </p>
          )}
        </>
      ) : null}
      {!covered && current === null && nextChange !== null ? (
        <p className={styles.note}>
          Rules start from {fmtDay(appliedFrom(nextChange.effectiveFrom))}.
        </p>
      ) : null}
      <dialog
        ref={rulesRef}
        className={panel.rulesDialog}
        aria-labelledby={rulesTitleId}
        onCancel={(event) => {
          // The save already posted; a refusal must not land in a closed box.
          if (rulesBusy) event.preventDefault();
        }}
        onClick={(event) => {
          if (event.target === rulesRef.current && !rulesBusy) rulesRef.current?.close();
        }}
      >
        <div className={panel.rulesHead}>
          <span className={panel.rulesMark} aria-hidden="true">
            <ClipboardCheck size={22} strokeWidth={2} />
          </span>
          <h2 id={rulesTitleId} className={panel.rulesTitle}>
            ESI rules and coverage
          </h2>
          <form method="dialog" className={panel.rulesCloseForm}>
            <button
              type="submit"
              className={panel.rulesClose}
              aria-label="Close ESI rules"
              disabled={rulesBusy}
            >
              <X size={20} strokeWidth={2} aria-hidden="true" />
            </button>
          </form>
        </div>
        {openCount > 0 ? (
          <EsiRulesForm
            key={openCount}
            values={values}
            defaults={defaults}
            covered={covered}
            inForceFrom={current === null ? null : appliedFrom(current.effectiveFrom)}
            scheduledFrom={nextChange === null ? null : appliedFrom(nextChange.effectiveFrom)}
            setLocked={setRulesBusy}
            close={() => rulesRef.current?.close()}
          />
        ) : null}
      </dialog>

      {covered ? (
        <EsiExclusionSection members={members.data} esiExclusions={esiExclusions} />
      ) : null}
    </div>
  );
}

function RuleRow({ term, value }: { term: string; value: string }) {
  return (
    <div className={styles.rulesRow}>
      <dt className={styles.rulesTerm}>{term}</dt>
      <dd className={styles.rulesValue}>{value}</dd>
    </div>
  );
}

type EsiConfigResult =
  { kind: string; state: "done" } | { kind: string; state: "error"; message: string };

function isKind(data: unknown, kind: string): data is EsiConfigResult {
  if (typeof data !== "object" || data === null) return false;
  return (data as { kind?: unknown }).kind === kind;
}
