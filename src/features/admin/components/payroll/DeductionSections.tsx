import { useState } from "react";
import type { ComponentType } from "react";
import {
  ArrowDown,
  ChevronRight,
  Circle,
  ReceiptText,
  ShieldCheck,
  SlidersHorizontal,
} from "lucide-react";
import type { Slice } from "../../slice";
import type {
  DeductionHeadView,
  PayrollEsiConfigListView,
  PayrollEsiExclusionsView,
  PayrollPfConfigView,
  PayrollPfExclusionsView,
} from "../../payrollViews";
import type { MemberRow } from "../../companyApi";
import type { RunOverrideRowView } from "../../payrollRunApi";
import { esiPolicyForMonth } from "../../esiForm";
import { StatutoryPanel } from "./StatutoryPanel";
import { EsiSection } from "./EsiSection";
import { DeductionsPanel } from "./DeductionsPanel";
import { OverrideControl } from "./OverrideDialog";
import styles from "./DeductionSections.module.css";

/**
 * The Deductions tab, in the leave-settings master-detail idiom: two section
 * cards — Government Deductions (PF and ESI) and Your Own Deductions (the
 * company's own heads) — with the selected section's cards below. The retired
 * Government Rules tab lives inside the statutory section, so every deduction
 * is set up in one place. Both sections' data is loaded once; switching the
 * card only changes what is shown.
 */

type SectionKey = "statutory" | "non-statutory";

const SECTIONS: ReadonlyArray<{
  key: SectionKey;
  name: string;
  rate: string;
  chip: string;
  Glyph: ComponentType<{ size?: number }>;
}> = [
  {
    key: "statutory",
    name: "Government Deductions",
    rate: "PF and ESI",
    chip: "PF and ESI rules",
    Glyph: ShieldCheck,
  },
  {
    key: "non-statutory",
    name: "Your Own Deductions",
    rate: "Your own deductions",
    chip: "Your rules",
    Glyph: ReceiptText,
  },
];

/** A PF revision is in force for the salary month when the newest dated row
 *  at or before that month's first day is covered; no rows means PF is off. */
function pfIsOn(rows: PayrollPfConfigView[], monthStart: string): boolean {
  return (
    rows
      .filter((row) => row.effectiveFrom <= monthStart)
      .sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom))
      .at(-1)?.covered ?? false
  );
}

export function DeductionSections({
  month,
  monthKnown = true,
  overrideAllowed,
  overrides,
  heads,
  members,
  pfRows,
  pfExclusions,
  esiConfig,
  esiExclusions,
}: {
  /** The salary month a one-off government deduction would apply to. */
  month: string;
  /** False when the salary month status failed to load. */
  monthKnown?: boolean;
  /** The month can take a one-off change (unlocked, and its status read). */
  overrideAllowed: boolean;
  /** The month's existing overrides, for the dialog's review list. */
  overrides: Slice<RunOverrideRowView[]>;
  heads: Slice<DeductionHeadView[]>;
  members: Slice<MemberRow[]>;
  pfRows: Slice<PayrollPfConfigView[]>;
  pfExclusions: Slice<PayrollPfExclusionsView>;
  esiConfig: Slice<PayrollEsiConfigListView>;
  esiExclusions: Slice<PayrollEsiExclusionsView>;
}) {
  const [selected, setSelected] = useState<SectionKey>("statutory");
  const current = SECTIONS.find((section) => section.key === selected) ?? SECTIONS[0];
  // A section reads as turned off when nothing in it will deduct. A failed
  // read is not "off": the section below shows its retry.
  const monthStart = `${month}-01`;
  const pfOn = pfRows.ok ? pfIsOn(pfRows.data, monthStart) : true;
  const esiOn = esiConfig.ok
    ? (esiPolicyForMonth(esiConfig.data.rows, monthStart)?.covered ?? false)
    : true;
  const statutoryOn = pfOn || esiOn;
  const nonStatutoryOn = heads.ok ? heads.data.some((head) => head.active) : true;
  const isOn = (key: SectionKey): boolean => (key === "statutory" ? statutoryOn : nonStatutoryOn);
  return (
    <div className={styles.main}>
      <div className={styles.cardRow}>
        {SECTIONS.map(({ key, name, rate, chip, Glyph }) => {
          const active = key === selected;
          const on = isOn(key);
          return (
            <button
              key={key}
              type="button"
              className={`${active ? styles.cardActive : styles.card}${on ? "" : ` ${styles.cardOff}`}`}
              aria-pressed={active}
              onClick={() => setSelected(key)}
            >
              <span className={styles.cardTop}>
                <span className={styles.titleGroup}>
                  <span className={active ? styles.glyphActive : styles.glyph} aria-hidden="true">
                    <Glyph size={16} />
                  </span>
                  <span className={styles.cardName}>{name}</span>
                </span>
                {active ? null : (
                  <span className={styles.badgeEdit}>
                    <Circle size={11} aria-hidden="true" />
                    Edit
                  </span>
                )}
              </span>
              <span className={styles.cardMeta}>
                <span className={styles.cardRate}>{rate}</span>
                <span className={styles.cardMode}>{chip}</span>
              </span>
              <span className={styles.cardFoot}>
                {active ? (
                  <>
                    {on ? (
                      <span className={styles.footPolicy}>
                        <SlidersHorizontal size={13} aria-hidden="true" />
                        Showing below
                      </span>
                    ) : null}
                    <ArrowDown
                      size={14}
                      className={on ? styles.footArrow : styles.footChevron}
                      aria-hidden="true"
                    />
                  </>
                ) : (
                  <>
                    <span className={styles.footSwitch}>Switch to {name}</span>
                    <ChevronRight size={14} className={styles.footChevron} aria-hidden="true" />
                  </>
                )}
              </span>
            </button>
          );
        })}
      </div>

      <section className={styles.editors} aria-labelledby={`deductions-${selected}`}>
        <h2 id={`deductions-${selected}`} className={styles.srOnly}>
          {current?.name} settings
        </h2>
        {selected === "statutory" ? (
          <>
            <div className={styles.statutoryGrid}>
              <StatutoryPanel
                month={month}
                monthKnown={monthKnown}
                members={members}
                pfRows={pfRows}
                pfExclusions={pfExclusions}
              />
              <EsiSection
                month={month}
                monthKnown={monthKnown}
                members={members}
                esiConfig={esiConfig}
                esiExclusions={esiExclusions}
              />
            </div>
            {members.ok && overrideAllowed ? (
              <div className={styles.overrideCard}>
                <span className={styles.overrideIcon} aria-hidden="true">
                  <SlidersHorizontal size={18} />
                </span>
                <div className={styles.overrideText}>
                  <h2 className={styles.overrideTitle}>Change a government deduction</h2>
                  <p className={styles.overrideLede}>
                    Set what one employee pays for PF, ESI or income tax in this month only. The
                    next month returns to the company rule.
                  </p>
                </div>
                <OverrideControl month={month} members={members.data} overrides={overrides} />
              </div>
            ) : null}
          </>
        ) : (
          <DeductionsPanel heads={heads} />
        )}
      </section>
    </div>
  );
}
