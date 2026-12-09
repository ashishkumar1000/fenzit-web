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
import { istFirstOfMonth, istToday } from "../../format";
import { esiPolicyForMonth } from "../../esiForm";
import { StatutoryPanel } from "./StatutoryPanel";
import { EsiSection } from "./EsiSection";
import { DeductionsPanel } from "./DeductionsPanel";
import styles from "./DeductionSections.module.css";

/**
 * The Deductions tab, in the leave-settings master-detail idiom: two section
 * cards — Statutory Deductions (PF and ESI) and Non-Statutory Deductions (the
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
    name: "Statutory Deductions",
    rate: "PF and ESI",
    chip: "Government rules",
    Glyph: ShieldCheck,
  },
  {
    key: "non-statutory",
    name: "Non-Statutory Deductions",
    rate: "Your own deductions",
    chip: "Your rules",
    Glyph: ReceiptText,
  },
];

/** A PF revision is in force today when the newest dated row at or before
 *  today is covered; no rows means PF is off. */
function pfIsOn(rows: PayrollPfConfigView[]): boolean {
  const today = istToday();
  return (
    rows
      .filter((row) => row.effectiveFrom <= today)
      .sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom))
      .at(-1)?.covered ?? false
  );
}

export function DeductionSections({
  heads,
  members,
  pfRows,
  pfExclusions,
  esiConfig,
  esiExclusions,
}: {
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
  const pfOn = pfRows.ok ? pfIsOn(pfRows.data) : true;
  const esiOn = esiConfig.ok
    ? (esiPolicyForMonth(esiConfig.data.rows, istFirstOfMonth(0))?.covered ?? false)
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
                    Click to Edit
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
          <div className={styles.statutoryGrid}>
            <StatutoryPanel members={members} pfRows={pfRows} pfExclusions={pfExclusions} />
            <EsiSection members={members} esiConfig={esiConfig} esiExclusions={esiExclusions} />
          </div>
        ) : (
          <DeductionsPanel heads={heads} />
        )}
      </section>
    </div>
  );
}
