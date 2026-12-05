import { SectionCard } from "../SectionCard";
import { DataTable } from "../Table";
import { LoadFailed } from "../LoadFailed";
import { fmtDayWithWeekday } from "../../format";
import { monthLabel } from "../../leaveDateMath";
import type { Slice } from "../../slice";
import type { PayslipBreakup } from "../../payslipBreakup";
import styles from "./PayslipBreakupCard.module.css";

/** "How the days were counted" for the latest payslip. Hidden until a slip exists. */
export function PayslipBreakupCard({ breakup }: { breakup: Slice<PayslipBreakup | null> }) {
  if (breakup.ok && breakup.data === null) return null;
  return (
    <SectionCard
      title={
        breakup.ok && breakup.data
          ? `How ${monthLabel(breakup.data.month)} days were counted`
          : "How the days were counted"
      }
      subtitle="Day by day, from attendance, leave and holidays. Only loss-of-pay days are deducted."
    >
      {!breakup.ok ? (
        <LoadFailed>The day-by-day breakup could not load.</LoadFailed>
      ) : breakup.data === null ? null : (
        <>
          <DataTable
            columns={["Date", "What it was", "Counts as"]}
            rows={breakup.data.rows.map((r) => [
              { text: fmtDayWithWeekday(r.date) },
              { text: r.what },
              { text: r.counts, quiet: !r.lop },
            ])}
            empty="No days to show."
          />
          {breakup.data.rows.length > 0 &&
          Math.abs(breakup.data.tableLopDays - breakup.data.slipLopDays) > 0.001 ? (
            <p className={styles.note}>
              This table reads today's attendance and shows {breakup.data.tableLopDays} loss-of-pay
              days. The payslip deducted {breakup.data.slipLopDays}. The payslip is what was paid;
              the difference means attendance changed or was read differently when payroll ran.
            </p>
          ) : null}
        </>
      )}
    </SectionCard>
  );
}
