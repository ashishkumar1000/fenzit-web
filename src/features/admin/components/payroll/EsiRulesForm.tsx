import { Info } from "lucide-react";
import { useFetcher } from "react-router";
// eslint-disable-next-line no-restricted-imports -- the effect focuses this dialog's first field, which mounts after showModal(); no server reads here
import { useEffect, useId, useRef, useState } from "react";
import type { adminPayrollAction } from "../../payrollAction";
import { fmtDay, istFirstOfMonth } from "../../format";
import {
  ESI_ROUNDING_WORDS,
  ESI_WAGE_BASE_WORDS,
  esiDraftErrors,
  esiDraftToBody,
  esiEffectiveStart,
  type EsiDraft,
  type EsiDraftErrors,
} from "../../esiForm";
import type { PayrollEsiConfigView, PayrollEsiDefaultsView } from "../../payrollViews";
import { Spinner } from "../../../../components/ui/Spinner";
import { TextInput } from "../../../../components/ui/TextInput";
import styles from "./EsiRulesForm.module.css";
import panel from "./StatutoryPanel.module.css";

/**
 * The ESI rules editor inside the card's dialog: every field editable, the
 * government figures one click away, and a new dated revision on save (an
 * existing same-date row is replaced, never deleted). This form's checks run
 * first for quick feedback; the route action and the BE validate again.
 */
export function EsiRulesForm({
  values,
  defaults,
  covered,
  inForceFrom,
  scheduledFrom,
  setLocked,
  close,
}: {
  values: PayrollEsiConfigView | PayrollEsiDefaultsView;
  defaults: PayrollEsiDefaultsView;
  covered: boolean;
  /** The revision the run applies this month; null when none has started. */
  inForceFrom: string | null;
  /** The next revision still to come, when one is saved. */
  scheduledFrom: string | null;
  /** Holds the host dialog's dismissals while the save posts. */
  setLocked: (locked: boolean) => void;
  close: () => void;
}) {
  const save = useFetcher<typeof adminPayrollAction>();
  const baseId = useId();
  const [draft, setDraft] = useState<EsiDraft>(() => ({
    effectiveFrom: istFirstOfMonth(1),
    employeeRate: values.employeeRate,
    employerRate: values.employerRate,
    wageCeiling: values.wageCeiling,
    dailyWageExemption: values.dailyWageExemption,
    wageBase: values.wageBase,
    rounding: values.rounding,
  }));
  const [attempted, setAttempted] = useState(false);
  const shown: EsiDraftErrors = attempted ? esiDraftErrors(draft) : {};
  const startsFrom = esiEffectiveStart(draft.effectiveFrom);
  // The dialog opened before this form existed, so the browser focused the
  // close button. The first rule is the way in, so it takes focus instead.
  useEffect(() => {
    document.getElementById(`${baseId}-employeeRate`)?.focus();
  }, [baseId]);
  const busy = save.state !== "idle";
  // A save already posted must not be dismissed into a closed dialog: the
  // refusal would be invisible and the owner would think it landed.
  useEffect(() => {
    setLocked(busy);
    return () => setLocked(false);
  }, [busy, setLocked]);
  const result = save.data !== undefined && isKind(save.data, "esi-config-save") ? save.data : null;
  const closed = useRef(false);
  if (result?.state === "done" && !closed.current) {
    closed.current = true;
    close();
  }
  const set = <K extends keyof EsiDraft>(key: K, value: EsiDraft[K]): void =>
    setDraft((current) => ({ ...current, [key]: value }));

  const submit = (): void => {
    const errors = esiDraftErrors(draft);
    setAttempted(true);
    if (Object.keys(errors).length > 0) {
      const first = (Object.keys(errors) as Array<keyof EsiDraft>)[0];
      if (first !== undefined) document.getElementById(`${baseId}-${first}`)?.focus();
      return;
    }
    const body = esiDraftToBody(draft, covered);
    if (body === null) return;
    const form = new FormData();
    form.set("intent", "esi-config-save");
    for (const [key, value] of Object.entries(body)) form.set(key, String(value));
    void save.submit(form, { method: "post" });
  };

  return (
    <form
      className={styles.form}
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <div className={panel.rulesBody}>
        <p className={panel.rulesCallout}>
          <Info size={18} strokeWidth={2} aria-hidden="true" />
          ESI is deducted only when the employee has an ESI number and is covered.
        </p>

        <dl className={panel.rulesTable}>
          <div className={panel.rulesRow}>
            <dt className={panel.rulesTerm}>Employees covered</dt>
            <dd className={panel.rulesValue}>
              {covered
                ? "Employees with an ESI number, within the ceiling, unless stopped below"
                : "No one"}
            </dd>
          </div>
          <div className={panel.rulesRow}>
            <dt className={panel.rulesTerm}>Coverage check</dt>
            <dd className={panel.rulesValue}>Every month</dd>
          </div>
          <div className={panel.rulesRow}>
            <dt className={panel.rulesTerm}>In force today</dt>
            <dd className={panel.rulesValue}>
              {inForceFrom === null ? "No revision yet" : fmtDay(inForceFrom)}
            </dd>
          </div>
          {scheduledFrom === null ? null : (
            <div className={panel.rulesRow}>
              <dt className={panel.rulesTerm}>Scheduled from</dt>
              <dd className={panel.rulesValue}>{fmtDay(scheduledFrom)}</dd>
            </div>
          )}
        </dl>

        <div className={styles.resetRow}>
          <h3 className={panel.rulesSectionTitle}>Change the rules</h3>
          <button
            type="button"
            className={styles.resetButton}
            onClick={() => {
              setDraft((current) => ({
                ...current,
                employeeRate: defaults.employeeRate,
                employerRate: defaults.employerRate,
                wageCeiling: defaults.wageCeiling,
                dailyWageExemption: defaults.dailyWageExemption,
                wageBase: defaults.wageBase,
                rounding: defaults.rounding,
              }));
              setAttempted(false);
            }}
          >
            Reset to default
          </button>
        </div>

        <div className={styles.formGrid}>
          <TextInput
            id={`${baseId}-employeeRate`}
            label="Employee share (%)"
            inputMode="decimal"
            value={draft.employeeRate}
            onChange={(value) => set("employeeRate", value)}
            maxLength={8}
            error={shown.employeeRate}
          />
          <TextInput
            id={`${baseId}-employerRate`}
            label="Employer share (%)"
            inputMode="decimal"
            value={draft.employerRate}
            onChange={(value) => set("employerRate", value)}
            maxLength={8}
            error={shown.employerRate}
          />
          <TextInput
            id={`${baseId}-wageCeiling`}
            label="Wage ceiling (₹ per month)"
            inputMode="decimal"
            value={draft.wageCeiling}
            onChange={(value) => set("wageCeiling", value)}
            maxLength={12}
            error={shown.wageCeiling}
            hint="Employees earning more than this in a month are not covered."
          />
          <TextInput
            id={`${baseId}-dailyWageExemption`}
            label="Daily-wage exemption (₹)"
            inputMode="decimal"
            value={draft.dailyWageExemption}
            onChange={(value) => set("dailyWageExemption", value)}
            maxLength={12}
            error={shown.dailyWageExemption}
            hint="No employee share when the average daily wage is at or below this. The employer share still applies. Enter 0 to turn it off."
          />
          <label className={styles.fieldLabel} htmlFor={`${baseId}-rounding`}>
            Rounding
            <select
              id={`${baseId}-rounding`}
              className={styles.select}
              value={draft.rounding}
              onChange={(event) => set("rounding", event.target.value as EsiDraft["rounding"])}
            >
              <option value="up">{ESI_ROUNDING_WORDS.up}</option>
              <option value="nearest">{ESI_ROUNDING_WORDS.nearest}</option>
              <option value="none">{ESI_ROUNDING_WORDS.none}</option>
            </select>
          </label>
          <label className={styles.fieldLabel} htmlFor={`${baseId}-wageBase`}>
            Wage base (Gross / Basic)
            <select
              id={`${baseId}-wageBase`}
              className={styles.select}
              value={draft.wageBase}
              onChange={(event) => set("wageBase", event.target.value as EsiDraft["wageBase"])}
            >
              <option value="basic">{ESI_WAGE_BASE_WORDS.basic} — basic salary only</option>
              <option value="gross">{ESI_WAGE_BASE_WORDS.gross} — total pay</option>
            </select>
          </label>
          <div className={styles.fieldWide}>
            <TextInput
              id={`${baseId}-effectiveFrom`}
              label="Rules start from"
              type="date"
              value={draft.effectiveFrom}
              onChange={(value) => set("effectiveFrom", value)}
              error={shown.effectiveFrom}
              hint={`Changes apply from the next month start. Coverage is checked every month. Starts from ${
                startsFrom === null ? "the date you pick" : fmtDay(startsFrom)
              }.`}
            />
          </div>
        </div>

        <p className={panel.rulesNote}>
          The default wage base is Basic. ESIC practice usually uses total wages, so Basic may
          deduct less. Choose Gross to follow that practice. Saving adds a new dated revision.
          Earlier dates change the months they cover, so pick next month unless you are correcting
          history.
        </p>
        {result?.state === "error" ? (
          <p className={panel.dialogError} role="alert">
            {result.message}
          </p>
        ) : null}
      </div>

      <div className={styles.formFooter}>
        <button type="button" className={panel.cancelButton} onClick={close} disabled={busy}>
          Cancel
        </button>
        <button type="submit" className={styles.primaryButton} disabled={busy}>
          {busy ? <Spinner size={13} /> : null}
          {busy ? "Saving…" : "Save rules"}
        </button>
      </div>
    </form>
  );
}

type EsiConfigResult =
  { kind: string; state: "done" } | { kind: string; state: "error"; message: string };

function isKind(data: unknown, kind: string): data is EsiConfigResult {
  if (typeof data !== "object" || data === null) return false;
  return (data as { kind?: unknown }).kind === kind;
}
