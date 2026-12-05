// eslint-disable-next-line no-restricted-imports -- the effect syncs the dialog's Esc/backdrop hold and closes it after an edit saves; no server reads here
import { useEffect, useId, useState, type FormEvent } from "react";
import { useFetcher } from "react-router";
import type { adminPayrollAction } from "../../payrollAction";
import { payOption, payRoster, useCallerId } from "../../payPickers";
import type { ExtrasActionResult } from "../../extrasAction";
import type { MemberRow } from "../../companyApi";
import { parseSignedMoney, repeatPreview } from "../../extrasMath";
import { fmtMonthHead } from "../../payrollFormat";
import { Dropdown } from "../Dropdown";
import { TextInput } from "../../../../components/ui/TextInput";
import type { ExtraRequest } from "./ExtraDialog";
import { AmountTip, WageTip } from "./ExtraFormTips";
import { ExtraFormFooter, ExtraSaved } from "./ExtraFormParts";
import dialogStyles from "../JobSettingsDialog.module.css";
import styles from "./ExtraForm.module.css";

const AMOUNT_ERROR = "Enter an amount, like 5000 or -500. It cannot be zero.";

/** The fetcher answer, when it is this form's own. */
function ownResult(data: unknown): ExtrasActionResult | null {
  if (typeof data !== "object" || data === null) return null;
  const kind = (data as { kind?: unknown }).kind;
  return kind === "extra-add" || kind === "extra-edit" ? (data as ExtrasActionResult) : null;
}

export function ExtraForm({
  request,
  salaryMonth,
  members,
  close,
  setLocked,
  addAnother,
  openExisting,
}: {
  request: ExtraRequest;
  salaryMonth: string;
  members: MemberRow[];
  close: () => void;
  setLocked: (locked: boolean) => void;
  addAnother: (membershipId: string) => void;
  openExisting: (lineId: string) => void;
}) {
  // The fetcher lives in the keyed form, so a reopened dialog starts clean.
  const fetcher = useFetcher<typeof adminPayrollAction>();
  const titleId = useId();
  const callerId = useCallerId();
  const editing = request.mode === "edit" ? request.line : null;
  const month = editing?.month ?? salaryMonth;
  const roster = payRoster(members, callerId, (s) => s === "active");
  const [membershipId, setMembershipId] = useState(
    editing?.membershipId ?? (request.mode === "add" ? (request.membershipId ?? "") : ""),
  );
  const [label, setLabel] = useState(editing?.label ?? "");
  const [amountText, setAmountText] = useState(editing ? String(editing.amount) : "");
  const [wage, setWage] = useState(editing?.tag === "wage");
  const [acknowledged, setAcknowledged] = useState(false);
  const [repeat, setRepeat] = useState(false);
  const [repeatText, setRepeatText] = useState("2");
  const [touched, setTouched] = useState<Set<string>>(new Set());
  const [submitted, setSubmitted] = useState(false);
  const [key, setKey] = useState(() => crypto.randomUUID());
  const [rotatedFor, setRotatedFor] = useState<unknown>(null);
  const [backFrom, setBackFrom] = useState<unknown>(null);
  const busy = fetcher.state !== "idle";
  const result = fetcher.state === "idle" ? ownResult(fetcher.data) : null;

  // A timed-out save that did land, retried with changed values, earns
  // IDEMPOTENCY_KEY_REUSED: the next try needs a fresh key.
  if (result?.code === "IDEMPOTENCY_KEY_REUSED" && rotatedFor !== fetcher.data) {
    setRotatedFor(fetcher.data);
    setKey(crypto.randomUUID());
  }
  useEffect(() => {
    setLocked(busy);
    return () => setLocked(false);
  }, [busy, setLocked]);
  // A refused save leaves focus on the page body (the Save button was disabled
  // while it posted); the reason is the first thing to check or change.
  useEffect(() => {
    if (result?.state === "error") document.getElementById(`${titleId}-label`)?.focus();
  }, [result, titleId]);
  const editDone = editing !== null && result?.state === "done";
  useEffect(() => {
    if (editDone) close();
  }, [editDone, close]);

  const amount = parseSignedMoney(amountText);
  const repeatCount = Number(repeatText);
  const repeatValid =
    !repeat || (Number.isInteger(repeatCount) && repeatCount >= 2 && repeatCount <= 12);
  // The BE re-asks only for a NEW negative amount (offcycle-update D-rule).
  const needsAck = amount !== null && amount < 0 && (editing === null || amount !== editing.amount);
  const show = (field: string) => submitted || touched.has(field);
  const labelError = label.trim() === "" && show("label") ? "Enter a reason." : undefined;
  const amountError = amount === null && show("amount") ? AMOUNT_ERROR : undefined;
  const repeatError = !repeatValid && show("repeat") ? "Choose 2 to 12 months." : undefined;
  const member = members.find((m) => m.membershipId === membershipId) ?? null;
  const employeeName = member?.name ?? editing?.employeeName ?? "";
  const options = roster.map((m) => payOption(m, m.membershipId));
  if (editing !== null && !options.some((o) => o.value === editing.membershipId)) {
    options.unshift({
      value: editing.membershipId,
      label: editing.employeeName ?? "Unknown employee",
      meta: "",
    });
  }

  // Changing anything the over-salary warning was about withdraws it, so
  // "Save anyway" can never confirm values the user was not warned about.
  const edits =
    <T,>(set: (value: T) => void) =>
    (value: T) => {
      setBackFrom(fetcher.data);
      set(value);
    };
  const onBlur = (field: string) => () => setTouched((prev) => new Set(prev).add(field));
  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    setSubmitted(true);
    if (
      membershipId === "" ||
      label.trim() === "" ||
      amount === null ||
      !repeatValid ||
      (needsAck && !acknowledged)
    ) {
      event.preventDefault();
    }
  };

  if (result?.state === "done" && editing === null) {
    return (
      <ExtraSaved
        titleId={titleId}
        message={result.message}
        close={close}
        addAnother={() => addAnother(membershipId)}
      />
    );
  }
  const confirming = result?.state === "confirm" && backFrom !== fetcher.data;
  const error = result?.state === "error" ? result : null;
  return (
    <fetcher.Form
      method="post"
      action="/admin/company/payroll"
      className={dialogStyles.dialogForm}
      onSubmit={onSubmit}
      noValidate
    >
      <input type="hidden" name="intent" value={editing ? "extra-edit" : "extra-add"} />
      <input type="hidden" name="month" value={month} />
      <input type="hidden" name="membershipId" value={membershipId} />
      <input
        type="hidden"
        name="employeeUserId"
        value={member?.userId ?? editing?.employeeUserId ?? ""}
      />
      <input type="hidden" name="employeeName" value={employeeName} />
      <input type="hidden" name="amount" value={amountText} />
      <input type="hidden" name="wage" value={String(amount !== null && amount > 0 && wage)} />
      <input type="hidden" name="acknowledged" value={String(needsAck && acknowledged)} />
      {editing ? (
        <>
          <input type="hidden" name="lineId" value={editing.id} />
          <input type="hidden" name="originalMembershipId" value={editing.membershipId} />
        </>
      ) : (
        <input type="hidden" name="idempotencyKey" value={key} />
      )}
      {repeat && editing === null ? (
        <input type="hidden" name="repeatMonths" value={repeatText} />
      ) : null}
      <h3 id={titleId} className={dialogStyles.dialogTitle}>
        {editing ? "Edit extra payment" : "Add extra payment"}
      </h3>
      <Dropdown
        label="Employee"
        options={options}
        value={membershipId}
        onChange={edits(setMembershipId)}
      />
      {submitted && membershipId === "" ? (
        <p className={dialogStyles.dialogError} role="alert">
          Choose an employee.
        </p>
      ) : null}
      <p className={styles.fact}>
        Month: <strong>{fmtMonthHead(month)}</strong>
      </p>
      {editing === null ? (
        <label className={dialogStyles.switchRow}>
          <input
            type="checkbox"
            checked={repeat}
            onChange={(e) => edits(setRepeat)(e.target.checked)}
          />
          <span>Repeat every month</span>
        </label>
      ) : null}
      {repeat && editing === null ? (
        <div onBlur={onBlur("repeat")}>
          <TextInput
            id={`${titleId}-repeat`}
            label="For how many months"
            value={repeatText}
            onChange={edits(setRepeatText)}
            inputMode="numeric"
            maxLength={2}
            error={repeatError}
          />
          {repeatValid && amount !== null ? (
            <p className={styles.preview}>{repeatPreview(month, repeatCount, amount)}</p>
          ) : null}
        </div>
      ) : null}
      <div onBlur={onBlur("label")}>
        <TextInput
          id={`${titleId}-label`}
          name="label"
          label="Reason"
          value={label}
          onChange={setLabel}
          maxLength={80}
          error={labelError}
        />
      </div>
      <div onBlur={onBlur("amount")}>
        <TextInput
          id={`${titleId}-amount`}
          label="Amount (₹)"
          value={amountText}
          onChange={edits(setAmountText)}
          // Plain text: iOS's decimal keypad has no minus key for a recovery.
          inputMode="text"
          autoComplete="off"
          hint={amount === null ? undefined : amount < 0 ? "Recovery" : "Earning"}
          labelHint={<AmountTip />}
          error={amountError}
        />
      </div>
      {amount !== null && amount > 0 ? (
        <div className={styles.switchWithTip}>
          <label className={dialogStyles.switchRow}>
            <input
              type="checkbox"
              checked={wage}
              onChange={(e) => edits(setWage)(e.target.checked)}
            />
            <span>
              This is salary owed from an earlier month (PF applies)
              <small>Leave this off for a bonus, incentive or overtime.</small>
            </span>
          </label>
          <WageTip />
        </div>
      ) : null}
      {needsAck ? (
        <label className={dialogStyles.switchRow}>
          <input
            type="checkbox"
            checked={acknowledged}
            onChange={(e) => setAcknowledged(e.target.checked)}
          />
          <span>
            I confirm the company is responsible for this deduction.
            <small>Tick this to save a recovery.</small>
          </span>
        </label>
      ) : null}
      <ExtraFormFooter
        error={error}
        confirmMessage={confirming ? (result?.message ?? "") : null}
        busy={busy}
        saveBlocked={needsAck && !acknowledged}
        close={close}
        goBack={() => setBackFrom(fetcher.data)}
        openExisting={openExisting}
      />
    </fetcher.Form>
  );
}
