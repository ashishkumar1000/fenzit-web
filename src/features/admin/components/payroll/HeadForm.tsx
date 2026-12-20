import { useFetcher } from "react-router";
import { useId, useState } from "react";
import type { adminPayrollAction } from "../../payrollAction";
import { fmtDay, istToday } from "../../format";
import { esiEffectiveStart } from "../../esiForm";
import { normalizeMoney } from "../../payrollFormat";
import type { DeductionHeadView } from "../../payrollViews";
import { Spinner } from "../../../../components/ui/Spinner";
import { TextInput } from "../../../../components/ui/TextInput";
import dialogStyles from "../JobSettingsDialog.module.css";
import styles from "./HeadForm.module.css";

/**
 * The add/edit form for one deduction head. Editing keeps the name and the
 * start date fixed: that pair names the head, so changing either would add a
 * second head instead of changing this one.
 */
export function HeadForm({ head, close }: { head?: DeductionHeadView; close: () => void }) {
  const fetcher = useFetcher<typeof adminPayrollAction>();
  const titleId = useId();
  const editing = head !== undefined;
  const [name, setName] = useState(head?.name ?? "");
  const [kind, setKind] = useState<"flat" | "percent">(head?.kind ?? "flat");
  const [amount, setAmount] = useState(head?.amount ?? "");
  const [basis, setBasis] = useState<"basic" | "gross">(head?.basis ?? "gross");
  const [effectiveFrom, setEffectiveFrom] = useState(head?.effectiveFrom ?? istToday());
  const [amountTouched, setAmountTouched] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const busy = fetcher.state !== "idle";
  const savedKind = editing ? "head-update" : ("head-save" as const);
  const result = fetcher.data?.kind === savedKind ? fetcher.data : null;
  const percentNeedsBasis = kind === "percent";
  const rawAmount = amount.trim();
  const amountProblem =
    rawAmount === ""
      ? null
      : kind === "percent"
        ? !/^(100(\.00?)?|\d{1,2}(\.\d{1,2})?)$/.test(rawAmount)
          ? "Enter a percentage from 0 to 100, like 2.5 (up to 2 decimals)."
          : Number(rawAmount) <= 0
            ? "Enter a percentage more than 0 and up to 100."
            : null
        : (() => {
            const money = normalizeMoney(rawAmount);
            return money === null || Number(money) <= 0
              ? "Enter an amount more than 0, like 200 or 200.50 (up to 2 decimals)."
              : null;
          })();
  const amountError =
    amountTouched || submitted
      ? rawAmount === ""
        ? kind === "percent"
          ? "Enter a percentage from 0 to 100."
          : "Enter an amount."
        : (amountProblem ?? undefined)
      : undefined;
  const ready =
    name.trim() !== "" && rawAmount !== "" && amountProblem === null && effectiveFrom !== "";
  const appliedFrom =
    effectiveFrom === "" ? null : (esiEffectiveStart(effectiveFrom) ?? effectiveFrom);
  const appliedLabel = appliedFrom === null ? null : fmtDay(appliedFrom);
  if (result !== null && result.state === "done") {
    return (
      <div className={dialogStyles.dialogForm}>
        <h3 id={titleId} className={dialogStyles.dialogTitle}>
          {editing ? "Deduction Updated" : "Deduction Added"}
        </h3>
        <p className={dialogStyles.savedMark} role="status">
          {editing
            ? `"${name.trim()}" has been updated. It applies from ${appliedLabel ?? ""}.`
            : `"${name.trim()}" will be deducted from ${appliedLabel ?? ""}.`}
        </p>
        <div className={dialogStyles.dialogActions}>
          <button type="button" className={dialogStyles.saveButton} onClick={close}>
            Close
          </button>
        </div>
      </div>
    );
  }
  return (
    <fetcher.Form
      method="post"
      className={dialogStyles.dialogForm}
      onSubmit={(event) => {
        setSubmitted(true);
        if (!ready) event.preventDefault();
      }}
    >
      <input type="hidden" name="intent" value={editing ? "head-update" : "head-save"} />
      {editing ? <input type="hidden" name="headId" value={head.id} /> : null}
      <h3 id={titleId} className={dialogStyles.dialogTitle}>
        {editing ? "Edit Deduction" : "Add Deduction"}
      </h3>
      {editing ? (
        <>
          <p className={styles.lockedRow}>
            <span className={styles.lockedLabel}>Deduction Name</span>
            <span className={styles.lockedValue}>{name}</span>
          </p>
          <p className={styles.lockedRow}>
            <span className={styles.lockedLabel}>Starts From</span>
            <span className={styles.lockedValue}>{appliedLabel ?? fmtDay(effectiveFrom)}</span>
          </p>
        </>
      ) : (
        <TextInput
          id={`${titleId}-name`}
          name="name"
          label="Deduction name"
          value={name}
          onChange={setName}
          autoComplete="off"
          maxLength={60}
        />
      )}
      <label className={styles.fieldLabel}>
        Deduction type
        <select
          name="kind"
          className={styles.select}
          value={kind}
          onChange={(event) => {
            setKind(event.target.value === "percent" ? "percent" : "flat");
            if (amount.trim() !== "") setAmountTouched(true);
          }}
        >
          <option value="flat">Fixed Amount Every Month</option>
          <option value="percent">Percentage of Salary</option>
        </select>
      </label>
      <TextInput
        id={`${titleId}-amount`}
        name="amount"
        label={kind === "percent" ? "Percentage" : "Amount per month"}
        inputMode="decimal"
        value={amount}
        onChange={setAmount}
        placeholder={kind === "percent" ? "2" : "200"}
        maxLength={16}
        onBlur={() => setAmountTouched(true)}
        error={amountError}
        hint={
          kind === "percent"
            ? "Enter a percentage more than 0 and up to 100, with up to 2 decimal places."
            : "Enter an amount more than 0, with up to 2 decimal places."
        }
      />
      {percentNeedsBasis ? (
        <label className={styles.fieldLabel}>
          Calculate Percentage On
          <select
            name="basis"
            className={styles.select}
            value={basis}
            onChange={(event) => setBasis(event.target.value === "basic" ? "basic" : "gross")}
          >
            <option value="gross">Total Salary</option>
            <option value="basic">Basic Salary</option>
          </select>
        </label>
      ) : null}
      {editing ? null : (
        <TextInput
          id={`${titleId}-date`}
          name="effectiveFrom"
          label="Starts from"
          type="date"
          value={effectiveFrom}
          onChange={setEffectiveFrom}
          error={submitted && effectiveFrom === "" ? "Pick the start date." : undefined}
        />
      )}
      <p className={dialogStyles.dialogHint}>
        {editing
          ? `Change the type or the amount here. The name and the start date stay as they are${appliedLabel === null ? "" : `; it applies from ${appliedLabel}`}.`
          : `Choose the date from which this deduction should start.${
              appliedLabel === null
                ? ""
                : ` It applies from the first salary month whose first day is on or after that date (${appliedLabel}).`
            }\nIf you save another deduction with the same name and date, the old one will be replaced.`}
      </p>
      {result !== null && result.state === "error" ? (
        <p className={dialogStyles.dialogError} role="alert">
          {result.message}
        </p>
      ) : null}
      <div className={dialogStyles.dialogActions}>
        <button type="button" className={dialogStyles.quietButton} onClick={close}>
          Cancel
        </button>
        <button type="submit" className={dialogStyles.saveButton} disabled={busy || !ready}>
          {busy ? <Spinner size={13} /> : null}
          {busy ? "Saving…" : editing ? "Save Changes" : "Save"}
        </button>
      </div>
    </fetcher.Form>
  );
}
