import { useRef, useState } from "react";
import { Link } from "react-router";
import { Plus } from "lucide-react";
import type { ExtrasTabData } from "../../extrasLoaders";
import type { OffCycleLineView } from "../../extrasApi";
import { isPayTracked, useCallerId } from "../../payPickers";
import { fmtMonthHead } from "../../payrollFormat";
import { EmptyState } from "../EmptyState";
import { LoadFailed } from "../LoadFailed";
import { ExtrasTable, type ExtrasTableAction } from "./ExtrasTable";
import { ExtrasMonthNav } from "./ExtrasMonthNav";
import { useExtraDialog } from "./ExtraDialog";
import { useCancelDialog } from "./ExtraCancelDialog";
import styles from "./ExtrasPanel.module.css";

/**
 * The Extra Payments tab (28-13, 28-14): one employee's one-off pay or
 * recovery in the salary month. Add only in the salary month while it is
 * unlocked; Staged lines can be edited and cancelled; an Applied (paid)
 * line is fixed with a new line in the salary month. Another month is
 * read-only. `?employee=` filters to one employee (the profile's link).
 */

const BASE = "/admin/company/payroll?tab=extras";

export function ExtrasPanel({ data }: { data: ExtrasTabData }) {
  const { month, salaryMonth, monthLocked, lines, members, filter, employeeNotFound } = data;
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [announcement, setAnnouncement] = useState("");
  const callerId = useCallerId();
  const roster = members.ok ? members.data : [];
  const salaryMonthOpen = !(month === salaryMonth && monthLocked);
  const extraDialog = useExtraDialog({
    salaryMonth,
    members: roster,
    findLine: (id) => data.allLines.find((line) => line.id === id) ?? null,
  });
  const cancelDialog = useCancelDialog({
    action: "/admin/company/payroll",
    onDone: (message) => {
      setAnnouncement(message);
      // The row is gone, so focus lands on the table's heading.
      headingRef.current?.focus();
    },
  });
  // Cancel gates only on pay authority: a deactivated or removed person's
  // staged line must stay cancellable. With no roster the BE refuses.
  const canCancel = (line: OffCycleLineView) =>
    roster.find((m) => m.membershipId === line.membershipId)?.canEditPay !== false;
  const activeMember = (line: OffCycleLineView) =>
    roster.some(
      (m) =>
        m.membershipId === line.membershipId &&
        isPayTracked(m) &&
        m.userId !== callerId &&
        m.canEditPay !== false &&
        m.status === "active",
    );
  // A locked month says so before the salary-month rule: once the month is
  // locked the salary month has moved on, and "can only be added to March"
  // would not tell the user why this month is closed (28-15).
  const addReason = !members.ok
    ? "Could not load the employee list. Reload the page to add an extra payment."
    : monthLocked
      ? `${fmtMonthHead(month)} is locked.`
      : month !== salaryMonth
        ? `Extra payments can only be added to ${fmtMonthHead(salaryMonth)}.`
        : null;
  // The empty help names the actual cause: the three reasons Add is blocked
  // read differently, and "add one above" would be advice the month refuses.
  const emptyHelp = !members.ok
    ? "The employee list could not load. Reload the page to add an extra payment."
    : monthLocked
      ? "This month is locked. Extra payments for it can no longer be added."
      : month !== salaryMonth
        ? "Extra payments added in the salary month show here."
        : "Add a one-time extra payment or deduction to an employee's salary this month.";
  const hrefFor = (m: string) =>
    `${BASE}&month=${m}${filter !== null ? `&employee=${encodeURIComponent(filter.userId)}` : ""}`;
  const onAction = (action: ExtrasTableAction) => {
    if (action.type === "edit") extraDialog.open({ mode: "edit", line: action.line });
    else if (action.type === "fix")
      extraDialog.open({ mode: "add", membershipId: action.line.membershipId });
    else cancelDialog.open({ line: action.line, group: action.type === "cancel-group" });
  };
  const presetForAdd = filter !== null && filter.status === "active" ? filter.membershipId : null;
  const who = filter?.name ?? "this employee";

  return (
    <div className={styles.stack}>
      <div className={styles.card}>
        <div className={styles.head}>
          <h2 ref={headingRef} tabIndex={-1} className={styles.title}>
            Extra payments
          </h2>
          <div className={styles.navSlot}>
            <ExtrasMonthNav month={month} salaryMonth={salaryMonth} hrefFor={hrefFor} />
          </div>
          <div className={styles.addBlock}>
            <button
              type="button"
              className={styles.addButton}
              disabled={addReason !== null}
              aria-describedby={addReason !== null ? "extras-add-reason" : undefined}
              aria-haspopup="dialog"
              onClick={() => extraDialog.open({ mode: "add", membershipId: presetForAdd })}
            >
              <Plus size={16} strokeWidth={1.75} aria-hidden="true" />
              Add extra payment
            </button>
          </div>
          {addReason !== null ? (
            <p id="extras-add-reason" className={styles.addReason}>
              {addReason}
            </p>
          ) : null}
        </div>
        <p className={styles.panelLede}>
          One-off pay or recovery for one employee in the salary month.
        </p>
        {filter !== null ? (
          <p className={styles.chip}>
            Showing {filter.name ?? "one employee"}.{" "}
            <Link to={`${BASE}&month=${month}`} className={styles.link}>
              Show everyone
            </Link>
          </p>
        ) : null}
        {employeeNotFound ? (
          <p className={styles.hint} role="status">
            We could not find that employee. Showing all employees.
          </p>
        ) : null}
        <p className={styles.srOnly} role="status">
          {announcement}
        </p>
        {!lines.ok ? (
          <LoadFailed>We could not load the extra payments.</LoadFailed>
        ) : lines.data.length === 0 ? (
          <EmptyState
            art="extras"
            headingLevel={3}
            title={
              filter !== null
                ? `No extra payments for ${who} in ${fmtMonthHead(month)}.`
                : `No extra payments for ${fmtMonthHead(month)}.`
            }
            description={emptyHelp}
          />
        ) : (
          <ExtrasTable
            caption={`Extra payments for ${fmtMonthHead(month)}`}
            lines={lines.data}
            monthLocked={monthLocked}
            mode="tab"
            canCancel={canCancel}
            canEdit={activeMember}
            canFix={(line) => members.ok && salaryMonthOpen && activeMember(line)}
            onAction={onAction}
          />
        )}
      </div>
      {extraDialog.element}
      {cancelDialog.element}
    </div>
  );
}
