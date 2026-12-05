import { useId } from "react";
import type { OffCycleLineView } from "../../extrasApi";
import { extrasTotals, fmtSigned, nameOf, recoveryNote, rowState } from "../../extrasMath";
import { fmtMonthHead } from "../../payrollFormat";
import { FixTip } from "./FixTip";
import { InfoTip } from "./InfoTip";
import tipStyles from "./InfoTip.module.css";
import styles from "./ExtrasTable.module.css";

/**
 * The month's extra payments as one semantic table (28-13), shared by the
 * Extra Payments tab and the profile's Extras card. At narrow widths it
 * stacks into one card per row with each cell's column name injected (the
 * `responsive-table` guide). Row actions are inline buttons, each named
 * with its row ("Edit Diwali bonus for Ravi Kumar"), not a popover menu.
 */

export type ExtrasTableAction =
  | { type: "edit"; line: OffCycleLineView }
  | { type: "cancel"; line: OffCycleLineView }
  | { type: "cancel-group"; line: OffCycleLineView }
  | { type: "fix"; line: OffCycleLineView };

export function ExtrasTable({
  caption,
  lines,
  monthLocked,
  mode,
  canFix,
  canCancel = () => true,
  canEdit = () => true,
  onAction,
}: {
  caption: string;
  lines: OffCycleLineView[];
  monthLocked: boolean;
  /** `card` (the profile) offers only the cancels. */
  mode: "tab" | "card";
  /** Whether "Fix with a new line" can open for this Applied line. */
  canFix: (line: OffCycleLineView) => boolean;
  /** Whether the Cancel buttons are offered for this line (default: always). */
  canCancel?: (line: OffCycleLineView) => boolean;
  /** Whether Edit is offered for this line (default: always). */
  canEdit?: (line: OffCycleLineView) => boolean;
  onAction: (action: ExtrasTableAction) => void;
}) {
  const captionId = useId();
  const totals = extrasTotals(lines);
  return (
    <div className={styles.block}>
      <div
        className={styles.scroller}
        role="region"
        aria-labelledby={captionId}
        // A scrollable region must be reachable by keyboard (the guide).
        tabIndex={0}
      >
        <table className={styles.table}>
          <caption id={captionId} className={styles.caption}>
            {caption}
          </caption>
          <thead>
            <tr>
              <th scope="col">Employee</th>
              <th scope="col">Reason</th>
              <th scope="col">Amount</th>
              <th scope="col">Status</th>
              <th scope="col">
                <span className={styles.srOnly}>Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {lines.map((line) => (
              <Row
                key={line.id}
                line={line}
                monthLocked={monthLocked}
                mode={mode}
                canFix={canFix(line)}
                canCancel={canCancel(line)}
                canEdit={canEdit(line)}
                onAction={onAction}
              />
            ))}
          </tbody>
        </table>
      </div>
      <dl className={styles.totals}>
        <div>
          <dt>Earnings</dt>
          <dd>{fmtSigned(totals.earnings)}</dd>
        </div>
        <div>
          <dt>Recoveries</dt>
          <dd>{totals.recoveries > 0 ? fmtSigned(-totals.recoveries) : fmtSigned(0)}</dd>
        </div>
        <div>
          <dt>Net</dt>
          <dd>{fmtSigned(totals.net)}</dd>
        </div>
        {totals.carried > 0 ? (
          <div>
            <dt>Carried to the next salary</dt>
            <dd>{fmtSigned(totals.carried)}</dd>
          </div>
        ) : null}
      </dl>
    </div>
  );
}

function Row({
  line,
  monthLocked,
  mode,
  canFix,
  canCancel,
  canEdit,
  onAction,
}: {
  line: OffCycleLineView;
  monthLocked: boolean;
  mode: "tab" | "card";
  canFix: boolean;
  canCancel: boolean;
  canEdit: boolean;
  onAction: (action: ExtrasTableAction) => void;
}) {
  const state = rowState(line, monthLocked);
  const who = `${line.label} for ${nameOf(line)}`;
  const note = recoveryNote(line);
  const recovery = line.amount < 0;
  return (
    <tr>
      <th scope="row" className={styles.nameCell} data-label="Employee">
        {nameOf(line)}
      </th>
      <td data-label="Reason">
        <span className={styles.reason}>{line.label}</span>
        {line.repeatSummary !== null && line.repeatSummary.lastMonth !== line.month ? (
          <span className={styles.badge}>
            Repeats until {fmtMonthHead(line.repeatSummary.lastMonth)}
          </span>
        ) : null}
        {line.runSkipReason ? <span className={styles.warn}>{line.runSkipReason}</span> : null}
        {note !== null ? <span className={styles.note}>{note}</span> : null}
      </td>
      <td data-label="Amount" className={styles.amountCell}>
        {fmtSigned(line.amount)}
        <span className={styles.kind}>
          {recovery ? "Recovery" : line.tag === "wage" ? "Earning · PF applies" : "Earning"}
        </span>
      </td>
      <td data-label="Status">
        <span className={styles.pill} data-status={line.status}>
          {line.status === "staged" ? "Staged" : "Applied"}
        </span>
        {line.status === "staged" ? (
          <InfoTip label="What does Staged mean?" title="What is Staged?">
            <span>
              <b>Staged</b> means the extra payment is saved, but the employee has not got the money
              yet.
            </span>
            <table className={tipStyles.table}>
              <thead>
                <tr>
                  <th scope="col">Status</th>
                  <th scope="col">Paid?</th>
                  <th scope="col">Can I change it?</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th scope="row">Staged</th>
                  <td>
                    <span className={tipStyles.wait}>Not yet</span>
                  </td>
                  <td>
                    <span className={tipStyles.yes}>Yes</span> Edit or cancel
                  </td>
                </tr>
                <tr>
                  <th scope="row">Applied</th>
                  <td>
                    <span className={tipStyles.yes}>Paid</span>
                  </td>
                  <td>
                    <span className={tipStyles.no}>No</span> Add a new line to fix it
                  </td>
                </tr>
              </tbody>
            </table>
            <small>
              When you run this month&rsquo;s salary, every Staged line gets paid and becomes
              Applied.
            </small>
          </InfoTip>
        ) : null}
      </td>
      <td data-label="Actions" className={styles.actions}>
        {mode === "tab" && canEdit && state.canEdit ? (
          <button
            type="button"
            className={styles.action}
            aria-label={`Edit ${who}`}
            aria-haspopup="dialog"
            onClick={() => onAction({ type: "edit", line })}
          >
            Edit
          </button>
        ) : null}
        {canCancel && state.canCancel ? (
          <button
            type="button"
            className={styles.action}
            aria-label={`Cancel ${who}`}
            aria-haspopup="dialog"
            onClick={() => onAction({ type: "cancel", line })}
          >
            Cancel
          </button>
        ) : null}
        {canCancel && state.canCancelGroup ? (
          <button
            type="button"
            className={styles.action}
            aria-label={`Cancel remaining months of ${who}`}
            aria-haspopup="dialog"
            onClick={() => onAction({ type: "cancel-group", line })}
          >
            Cancel remaining months
          </button>
        ) : null}
        {mode === "tab" && state.isApplied ? (
          canFix ? (
            <>
              <button
                type="button"
                className={styles.action}
                aria-label={`Fix ${who} with a new line`}
                aria-haspopup="dialog"
                onClick={() => onAction({ type: "fix", line })}
              >
                Fix with a new line
              </button>
              <FixTip />
            </>
          ) : (
            <span className={styles.hint}>
              Paid lines cannot change. Add a new line in the salary month to correct it.
            </span>
          )
        ) : null}
      </td>
    </tr>
  );
}
