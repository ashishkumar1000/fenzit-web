// eslint-disable-next-line no-restricted-imports -- the effects hold Esc/backdrop while posting, focus the safe button and report a finished cancel; no server reads here
import { useEffect, useId, useRef, useState } from "react";
import { useFetcher } from "react-router";
import { flushSync } from "react-dom";
import type { adminPayrollAction } from "../../payrollAction";
import type { ExtrasActionResult } from "../../extrasAction";
import type { OffCycleLineView } from "../../extrasApi";
import { fmtSigned, nameOf } from "../../extrasMath";
import { fmtMonthHead } from "../../payrollFormat";
import { Spinner } from "../../../../components/ui/Spinner";
import dialogStyles from "../JobSettingsDialog.module.css";
import styles from "./ExtraCancelDialog.module.css";

/**
 * Cancel one Staged extra payment, or a repeat's remaining Staged months
 * (28-13, 28-14). The safe "Keep it" has focus first. A 404 counts as
 * already cancelled (the action answers done). The fetcher lives in the
 * keyed form, so a reopened dialog never shows the last answer. `action`
 * lets the profile card post to the payroll route, which owns the intents.
 */

export type CancelRequest = { line: OffCycleLineView; group: boolean };

export function useCancelDialog({
  action,
  onDone,
}: {
  action: string;
  /** Called once with the success sentence after the dialog closes. */
  onDone: (message: string) => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [state, setState] = useState<{
    count: number;
    request: CancelRequest | null;
  }>({
    count: 0,
    request: null,
  });
  const [locked, setLocked] = useState(false);
  const open = (request: CancelRequest) => {
    // Render the fresh form first, so showModal() focuses its first field.
    flushSync(() => setState((s) => ({ count: s.count + 1, request })));
    if (dialogRef.current?.open !== true) dialogRef.current?.showModal();
  };
  const close = () => dialogRef.current?.close();
  const element = (
    <dialog
      ref={dialogRef}
      className={`${dialogStyles.dialog} ${styles.dialog}`}
      aria-label="Cancel extra payment"
      onCancel={(event) => {
        if (locked) event.preventDefault();
      }}
      onClick={(event) => {
        if (event.target === dialogRef.current && !locked) close();
      }}
    >
      {state.request !== null ? (
        <CancelForm
          key={state.count}
          request={state.request}
          action={action}
          close={close}
          setLocked={setLocked}
          onDone={onDone}
        />
      ) : null}
    </dialog>
  );
  return { open, element };
}

function CancelForm({
  request,
  action,
  close,
  setLocked,
  onDone,
}: {
  request: CancelRequest;
  action: string;
  close: () => void;
  setLocked: (locked: boolean) => void;
  onDone: (message: string) => void;
}) {
  const fetcher = useFetcher<typeof adminPayrollAction>();
  const keepRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const busy = fetcher.state !== "idle";
  const data = fetcher.data as ExtrasActionResult | undefined;
  const result =
    !busy &&
    data !== undefined &&
    (data.kind === "extra-cancel" || data.kind === "extra-cancel-group")
      ? data
      : null;
  const doneMessage = result?.state === "done" ? result.message : null;
  useEffect(() => {
    keepRef.current?.focus();
  }, []);
  useEffect(() => {
    setLocked(busy);
    return () => setLocked(false);
  }, [busy, setLocked]);
  useEffect(() => {
    if (doneMessage === null) return;
    close();
    onDone(doneMessage);
    // Run once per answer: the message text is the trigger.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doneMessage]);

  const { line, group } = request;
  const summary = line.repeatSummary;
  const left = summary?.stagedLeft ?? 0;
  const from = summary?.nextStagedMonth ?? line.month;
  const question = !group
    ? `Cancel ${nameOf(line)}'s ${line.label} (${fmtSigned(line.amount)}) for ${fmtMonthHead(line.month)}?`
    : left === 1
      ? `Cancel the remaining ${line.label} line for ${fmtMonthHead(from)}?`
      : `Cancel the ${left} remaining ${line.label} lines, from ${fmtMonthHead(from)}?`;
  return (
    <fetcher.Form method="post" action={action} className={dialogStyles.dialogForm}>
      <input type="hidden" name="intent" value={group ? "extra-cancel-group" : "extra-cancel"} />
      <input
        type="hidden"
        name={group ? "groupId" : "lineId"}
        value={group ? (line.repeatGroupId ?? "") : line.id}
      />
      <input type="hidden" name="label" value={line.label} />
      <input type="hidden" name="employeeName" value={nameOf(line)} />
      <h3 id={titleId} className={dialogStyles.dialogTitle}>
        {question}
      </h3>
      {group ? <p className={dialogStyles.dialogHint}>Lines already paid stay.</p> : null}
      {result?.state === "error" ? (
        <p className={dialogStyles.dialogError} role="alert">
          {result.message}
        </p>
      ) : null}
      <div className={dialogStyles.dialogActions}>
        <button
          ref={keepRef}
          type="button"
          className={dialogStyles.quietButton}
          onClick={close}
          disabled={busy}
        >
          Keep it
        </button>
        <button
          type="submit"
          className={styles.dangerButton}
          disabled={busy}
          aria-busy={busy ? true : undefined}
        >
          {busy ? <Spinner size={13} /> : null}
          {busy ? "Cancelling…" : group ? "Cancel remaining months" : "Cancel payment"}
        </button>
      </div>
    </fetcher.Form>
  );
}
