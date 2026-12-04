import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import type { OffCycleLineView } from "../../extrasApi";
import type { MemberRow } from "../../companyApi";
import { ExtraForm } from "./ExtraForm";
import dialogStyles from "../JobSettingsDialog.module.css";
import styles from "./ExtraDialog.module.css";

/**
 * The add / edit extra payment dialog (28-13, 28-14): a native modal
 * `<dialog>` (the `dialog` guide) whose form remounts on every open, so a
 * fresh idempotency key is minted and no earlier result shows. Esc and a
 * backdrop click are held while a save is posting (the OverrideDialog idiom);
 * the browser returns focus to the opener on close.
 */

export type ExtraRequest =
  { mode: "add"; membershipId: string | null } | { mode: "edit"; line: OffCycleLineView };

export function useExtraDialog({
  salaryMonth,
  members,
  findLine,
}: {
  salaryMonth: string;
  members: MemberRow[];
  /** Resolves a duplicate's clashing line, for "Open the existing line". */
  findLine: (id: string) => OffCycleLineView | null;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [state, setState] = useState<{
    count: number;
    request: ExtraRequest | null;
  }>({
    count: 0,
    request: null,
  });
  const [locked, setLocked] = useState(false);
  const open = (request: ExtraRequest) => {
    // Render the fresh form first, so showModal() focuses its first field.
    flushSync(() => setState((s) => ({ count: s.count + 1, request })));
    if (dialogRef.current?.open !== true) dialogRef.current?.showModal();
    // showModal() puts focus on the first control; with the employee already
    // chosen ("Add another", "Fix with a new line") the next thing to type is the reason.
    if (request.mode === "add" && request.membershipId !== null) {
      dialogRef.current?.querySelector<HTMLElement>('input[name="label"]')?.focus();
    }
  };
  const close = () => dialogRef.current?.close();
  // A tooltip open inside the dialog is dismissed first: Esc or a click
  // elsewhere closes the tip only, never the dialog with its typed values.
  const hideOpenTips = (): boolean => {
    let hidden = false;
    try {
      dialogRef.current?.querySelectorAll<HTMLElement>("[popover]:popover-open").forEach((tip) => {
        tip.hidePopover();
        hidden = true;
      });
    } catch {
      // No popover support: nothing to dismiss.
    }
    return hidden;
  };
  const title = state.request?.mode === "edit" ? "Edit extra payment" : "Add extra payment";
  const element = (
    <dialog
      ref={dialogRef}
      className={`${dialogStyles.dialog} ${styles.dialog}`}
      aria-label={title}
      onCancel={(event) => {
        if (locked || hideOpenTips()) event.preventDefault();
      }}
      onClick={(event) => {
        const target = event.target as Element;
        if (!target.closest("[popover], [popovertarget]") && hideOpenTips()) return;
        if (target === dialogRef.current && !locked) close();
      }}
    >
      {state.request !== null ? (
        <ExtraForm
          key={state.count}
          request={state.request}
          salaryMonth={salaryMonth}
          members={members}
          close={close}
          setLocked={setLocked}
          addAnother={(membershipId) => open({ mode: "add", membershipId })}
          openExisting={(id) => {
            const line = findLine(id);
            if (line !== null) open({ mode: "edit", line });
          }}
        />
      ) : null}
    </dialog>
  );
  return { open, element };
}
