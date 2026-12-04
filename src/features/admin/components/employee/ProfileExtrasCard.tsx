import { useState } from "react";
import { LinkButton } from "../../../../components/ui/LinkButton";
import type { Slice } from "../../slice";
import type { ProfileExtras } from "../../employeeProfilePayrollLoader";
import { fmtMonthHead } from "../../payrollFormat";
import { SectionCard } from "../SectionCard";
import { LoadFailed } from "../LoadFailed";
import { ExtrasTable, type ExtrasTableAction } from "../payroll/ExtrasTable";
import { ExtrasMonthNav } from "../payroll/ExtrasMonthNav";
import { useCancelDialog } from "../payroll/ExtraCancelDialog";
import styles from "./ProfileExtrasCard.module.css";

/**
 * 28-16: one month of this employee's extra payments on their profile, with
 * the same rows and totals as the Extra Payments tab filtered to them. The
 * card only cancels (Staged lines of an unlocked month); adding and editing
 * live on the tab, one link away. The cancel posts to the payroll route,
 * which owns the intents; the profile revalidates after any form post.
 */
export function ProfileExtrasCard({
  extras,
  memberName,
  memberUserId,
  basePath,
}: {
  extras: Slice<ProfileExtras>;
  memberName: string;
  memberUserId: string;
  basePath: string;
}) {
  const [announcement, setAnnouncement] = useState("");
  const cancelDialog = useCancelDialog({
    action: "/admin/company/payroll",
    onDone: setAnnouncement,
  });
  if (!extras.ok) {
    return (
      <SectionCard
        title="Extra payments"
        subtitle="One-off pay or recovery outside the salary structure."
      >
        <LoadFailed>The extra payments could not load.</LoadFailed>
      </SectionCard>
    );
  }
  const { month, salaryMonth, monthLocked, lines } = extras.data;
  const onAction = (action: ExtrasTableAction) => {
    if (action.type === "cancel" || action.type === "cancel-group") {
      cancelDialog.open({ line: action.line, group: action.type === "cancel-group" });
    }
  };
  return (
    <SectionCard
      title="Extra payments"
      subtitle="One-off pay or recovery outside the salary structure."
      meta={
        <LinkButton
          to={`/admin/company/payroll?tab=extras&month=${month}&employee=${encodeURIComponent(memberUserId)}`}
          variant="secondary"
        >
          Manage extra payments
        </LinkButton>
      }
    >
      <div className={styles.body}>
        <ExtrasMonthNav
          month={month}
          salaryMonth={salaryMonth}
          hrefFor={(m) => `${basePath}?tab=payroll&month=${m}`}
        />
        <p className={styles.srOnly} role="status">
          {announcement}
        </p>
        {lines.length === 0 ? (
          <p className={styles.empty}>
            No extra payments for {memberName} in {fmtMonthHead(month)}.
          </p>
        ) : (
          <ExtrasTable
            caption={`Extra payments for ${memberName} in ${fmtMonthHead(month)}`}
            lines={lines}
            monthLocked={monthLocked}
            mode="card"
            canFix={() => false}
            onAction={onAction}
          />
        )}
      </div>
      {cancelDialog.element}
    </SectionCard>
  );
}
