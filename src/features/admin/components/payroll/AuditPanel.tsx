import { ChevronDown } from "lucide-react";
import { useId, useRef, useState, type ReactNode } from "react";
import { dayKey, fmtDayHeading, fmtTime, fmtDay } from "../../format";
import { DIVISOR_WORDS, fmtMoney, fmtMonthHead } from "../../payrollFormat";
import { fmtRate } from "../../esiForm";
import { SKIP_LABELS } from "./RunsSummaryCard";
import type { DivisorConvention } from "../../payrollViews";
import type { AuditEntryView } from "../../payrollRunApi";
import type { MemberRow } from "../../companyApi";
import styles from "./AuditPanel.module.css";
import { LoadFailed } from "../LoadFailed";
import { EmptyState } from "../EmptyState";

/**
 * The payroll audit trail: every `payroll.*` entry the BE keeps, newest
 * first, with the actor and target resolved against the team list. The
 * details block is shaped per action — never raw JSON for the owner.
 */

type SliceOf<T> = { ok: true; data: T } | { ok: false };

/** Human labels for every action the BE emits. The wire carries the
 *  `payroll.`-prefixed action (the audit service filters on it); the
 *  prefix is stripped at the render boundary below, so the keys here are
 *  the bare names. */
const ACTION_LABELS: Record<string, string> = {
  run_completed: "Salary calculation completed",
  run_failed: "Salary calculation failed",
  month_locked: "Month locked",
  month_approved: "Month approved",
  run_override_set: "Government deduction amount changed",
  run_override_cleared: "Government deduction amount reset",
  offcycle_staged: "Extra payment added",
  offcycle_repeat_staged: "Repeating extra payment added",
  offcycle_repeat_cancelled: "Repeating extra payment cancelled",
  offcycle_skipped: "Extra payment skipped by the salary run",
  recovery_carried: "Recovery carried to the next salary",
  offcycle_updated: "Extra payment updated",
  offcycle_cancelled: "Extra payment cancelled",
  component_created: "Salary component added",
  component_updated: "Salary component updated",
  structure_saved: "Salary structure saved",
  head_saved: "Deduction added",
  head_updated: "Deduction changed",
  head_resumed: "Deduction resumed",
  head_deleted: "Deduction deleted",
  head_deactivated: "Deduction stopped",
  calendar_saved: "Salary settings updated",
  divisor_saved: "How a day's pay is worked out changed",
  state_rules_updated: "State government rules updated",
  pf_config_saved: "PF settings updated",
  pf_exclusion_set: "Employee's PF settings updated",
  esi_config_saved: "ESI settings updated",
  esi_exclusion_set: "Employee's ESI settings updated",
};

/** The label for an action the table above does not know yet: never show the
 *  machine key. "payroll.some_new_action" reads "Some new action". */
function labelFor(key: string, action: string): string {
  const known = ACTION_LABELS[key];
  if (known !== undefined) return known;
  const words = key
    .replace(/^payroll\./, "")
    .replaceAll("_", " ")
    .trim();
  if (words === "") return action;
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** A one-line read of the entry's details, per action — keyed exactly as
 *  the BE writes them (verified against each service's audit call; the
 *  read path passes `details` through untranslated). Money may arrive as
 *  2dp text or a raw number depending on the writer. */
function detailsLine(
  action: string,
  details: Record<string, unknown>,
  employeeOf: (membershipId: unknown) => string,
): string {
  const money = (value: unknown): string =>
    typeof value === "string"
      ? fmtMoney(value)
      : typeof value === "number" && Number.isFinite(value)
        ? fmtMoney(String(value))
        : "";
  const month = (value: unknown): string => (typeof value === "string" ? fmtMonthHead(value) : "");
  const overrideField = (value: unknown): string =>
    value === "tds"
      ? "TDS"
      : value === "esi_employee"
        ? "Employee's ESI amount"
        : value === "pf_employee"
          ? "Employee's PF amount"
          : "Government deduction amount";
  /** An effective date as "1 Oct 2026"; anything else as sent. A raw
   *  2027-01-01 in the history reads as a machine date, not a date. */
  const dayOrRaw = (value: unknown): string =>
    typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) ? fmtDay(value) : month(value);
  switch (action) {
    case "run_completed":
      return typeof details.payslips === "number"
        ? `${month(details.month)} – ${details.payslips} salary slips created.`
        : month(details.month);
    case "run_failed":
      return [month(details.month), typeof details.reason === "string" ? details.reason : ""]
        .filter((part) => part !== "")
        .join(" – ");
    case "month_approved":
      return month(details.month);
    case "month_locked": {
      const issued =
        typeof details.issuedOn === "string" && /^\d{4}-\d{2}-\d{2}$/.test(details.issuedOn)
          ? `Payslips issued ${fmtDay(details.issuedOn)}`
          : "";
      return [month(details.month), issued].filter((part) => part !== "").join(" – ");
    }
    case "run_override_set":
      return `${overrideField(details.field)} changed to ${money(details.amount)} for ${month(details.month)}`;
    case "run_override_cleared":
      return `${overrideField(details.field)} reset to the calculated amount for ${month(details.month)}`;
    case "offcycle_staged": {
      const signed = money(details.amount);
      const label = String(details.label ?? "");
      return signed !== "" ? `${label} – ${signed}` : label;
    }
    case "offcycle_updated": {
      const oldBlock = details.old as Record<string, unknown> | undefined;
      const newBlock = details.new as Record<string, unknown> | undefined;
      const oldLabel = typeof oldBlock?.label === "string" ? oldBlock.label : "";
      const newLabel = typeof newBlock?.label === "string" ? newBlock.label : "";
      return oldLabel !== newLabel ? `Old name: ${oldLabel}. New name: ${newLabel}.` : newLabel;
    }
    case "offcycle_cancelled": {
      const signed = money(details.amount);
      const label = String(details.label ?? "");
      return signed !== "" ? `${label} – ${signed}` : label;
    }
    case "offcycle_repeat_staged": {
      const span =
        typeof details.firstMonth === "string" && typeof details.lastMonth === "string"
          ? `${fmtMonthHead(details.firstMonth)} to ${fmtMonthHead(details.lastMonth)}`
          : "";
      const perMonth = money(details.amount);
      return [String(details.label ?? ""), perMonth !== "" ? `${perMonth} a month` : "", span]
        .filter((part) => part !== "")
        .join(" – ");
    }
    case "offcycle_repeat_cancelled": {
      const months = Array.isArray(details.months) ? details.months.length : 0;
      const count = months === 1 ? "1 month" : `${months} months`;
      return [String(details.label ?? ""), months > 0 ? count : "", money(details.total)]
        .filter((part) => part !== "")
        .join(" – ");
    }
    case "offcycle_skipped": {
      // Written by the run with no target: the employee is named here.
      const why =
        typeof details.reason === "string"
          ? (SKIP_LABELS[details.reason] ??
            (details.reason === "not_active_employee" ? "No longer an active employee" : ""))
          : "";
      return [
        employeeOf(details.membershipId),
        String(details.label ?? ""),
        money(details.amount),
        why,
      ]
        .filter((part) => part !== "")
        .join(" – ");
    }
    case "recovery_carried":
      return [employeeOf(details.membershipId), month(details.month), money(details.amount)]
        .filter((part) => part !== "")
        .join(" – ");
    case "component_created":
    case "component_updated":
      // The BE records the changed fields only, no name — the label above
      // already says what happened.
      return "";
    case "structure_saved": {
      const from = dayOrRaw(details.effective_from);
      return from === "" ? "" : `Starts from ${from}.`;
    }
    case "head_saved":
    case "head_updated":
    case "head_resumed": {
      const saved = details.saved as Record<string, unknown> | undefined;
      const previous = details.previous as Record<string, unknown> | undefined;
      const label = String(details.name ?? "");
      const next = money(saved?.amount ?? details.amount);
      const before = action === "head_updated" ? money(previous?.amount) : "";
      if (next === "") return label;
      // An edit records both figures; the line answers "what was it before".
      return before !== "" && before !== next
        ? `${label} – ${before} → ${next}`
        : `${label} – ${next}`;
    }
    case "head_deleted":
      return String(details.name ?? "");
    case "head_deactivated":
      return String(details.name ?? "");
    case "calendar_saved": {
      const from = dayOrRaw(details.effective_from);
      return from === "" ? "" : `Starts from ${from}.`;
    }
    case "divisor_saved": {
      const word = (value: unknown): string => {
        if (typeof value !== "string" || value === "") return "the old setting";
        return DIVISOR_WORDS[value as DivisorConvention]?.short ?? value;
      };
      return `From ${word(details.old)} to ${word(details.new)}`;
    }
    case "state_rules_updated":
      return details.notified === true ? "Marked as updated." : "Marked as not updated.";
    case "pf_config_saved":
      return `From ${dayOrRaw(details.effective_from)} – ${
        details.covered === true ? "PF will apply to employees." : "PF will not apply to employees."
      }`;
    case "pf_exclusion_set":
      return details.excluded === true
        ? "Employee is not covered by PF."
        : "Employee is covered by PF.";
    case "esi_config_saved": {
      const from = dayOrRaw(details.effective_from);
      const rate =
        typeof details.employeeRate === "string"
          ? `employee share ${fmtRate(details.employeeRate)}`
          : "";
      return [
        from === "" ? "" : `From ${from}`,
        rate,
        details.covered === true
          ? "ESI will apply to employees."
          : "ESI will not apply to employees.",
      ]
        .filter((part) => part !== "")
        .join(" – ");
    }
    case "esi_exclusion_set":
      return details.excluded === true
        ? "Employee is not covered by ESI."
        : "Employee is covered by ESI.";
    default:
      return "";
  }
}

export function AuditPanel({
  entries,
  members,
}: {
  entries: SliceOf<AuditEntryView[]>;
  members: SliceOf<MemberRow[]>;
}) {
  // Declared before the read can fail, so the hook order never changes.
  // Collapsed-by-exception: every date band starts open, and one the reader
  // has closed stays closed across a refresh of the entries.
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const listsId = useId();
  const rowsId = useId();
  if (!entries.ok || !members.ok) {
    return (
      <div className={styles.card}>
        <LoadFailed>We could not load the history.</LoadFailed>
      </div>
    );
  }
  const nameFor = (userId: string): string =>
    members.data.find((m) => m.userId === userId)?.name ?? "Someone";
  const employeeOf = (membershipId: unknown): string =>
    members.data.find((m) => m.membershipId === membershipId)?.name ?? "An employee";
  const toggle = (id: string) =>
    setOpen((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  const toggleGroup = (key: string) =>
    setCollapsed((current) => {
      const next = new Set(current);
      if (!next.delete(key)) next.add(key);
      return next;
    });
  return (
    <div className={styles.card}>
      <h2 className={styles.panelTitle}>History</h2>
      <p className={styles.panelLede}>
        See all changes made to salary settings in your company. You can check who made the change,
        which employee it was for and what was changed.
      </p>
      {entries.data.length === 0 ? (
        <EmptyState
          art="setup"
          title="No changes have been recorded yet."
          description="Once you start making salary-related changes, they will appear here."
        />
      ) : (
        <div className={styles.groups}>
          {groupByDay(entries.data).map((group) => {
            const listId = `${listsId}-${group.key}`;
            const isCollapsed = collapsed.has(group.key);
            return (
              <DayBand
                key={group.key}
                heading={group.heading}
                count={group.entries.length}
                listId={listId}
                collapsed={isCollapsed}
                onToggle={() => toggleGroup(group.key)}
              >
                {group.entries.map((entry) => {
                  const key = entry.action.replace(/^payroll\./, "");
                  const label = labelFor(key, entry.action);
                  const line = detailsLine(key, entry.details, employeeOf);
                  const actor = nameFor(entry.actorId);
                  // A change to one's own record is not "a change for" — the
                  // actor and the target would say the same name twice.
                  const who =
                    entry.targetUserId === null
                      ? `${actor} made a change`
                      : entry.targetUserId === entry.actorId
                        ? `${actor} changed their own details`
                        : `${actor} made a change for ${nameFor(entry.targetUserId)}`;
                  const sentence = `${who}${line !== "" ? `: ${line}` : ""}`;
                  const expanded = open.has(entry.id);
                  const summaryId = `${rowsId}-${entry.id}`;
                  return (
                    <li key={entry.id} className={styles.entry}>
                      <button
                        type="button"
                        className={styles.row}
                        aria-expanded={expanded}
                        aria-controls={summaryId}
                        title={sentence}
                        onClick={() => toggle(entry.id)}
                      >
                        <span className={styles.dot} data-tone={toneFor(key)} aria-hidden="true" />
                        <span className={styles.label} title={label}>
                          {label}
                        </span>
                        <span className={styles.summary} id={summaryId} data-open={expanded}>
                          {sentence}
                        </span>
                        <time className={styles.when} dateTime={entry.createdAt}>
                          {fmtTime(entry.createdAt)}
                        </time>
                        <ChevronDown
                          className={styles.chevron}
                          data-open={expanded}
                          size={14}
                          aria-hidden="true"
                        />
                      </button>
                    </li>
                  );
                })}
              </DayBand>
            );
          })}
        </div>
      )}
      {entries.data.length >= 100 ? (
        <p className={styles.hint}>Showing the latest 100 changes.</p>
      ) : null}
    </div>
  );
}

/** One date band: a sticky, slim header that is itself the disclosure, and the
 *  rows it holds. The rows stay mounted so the band can animate shut — `inert`
 *  takes a closed band out of the tab order and the accessibility tree, and a
 *  row never keeps focus inside a band that is closing. */
function DayBand({
  heading,
  count,
  listId,
  collapsed,
  onToggle,
  children,
}: {
  heading: string;
  count: number;
  listId: string;
  collapsed: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  const headerRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const headingId = useId();
  const toggle = () => {
    if (!collapsed && listRef.current?.contains(document.activeElement)) headerRef.current?.focus();
    onToggle();
  };
  return (
    <section className={styles.group} aria-labelledby={headingId}>
      <h3 className={styles.groupHead} id={headingId}>
        <button
          ref={headerRef}
          type="button"
          className={styles.groupToggle}
          aria-expanded={!collapsed}
          aria-controls={listId}
          onClick={toggle}
        >
          <span>{heading}</span>
          <span className={styles.groupCount}>
            · {count} {count === 1 ? "event" : "events"}
          </span>
          <ChevronDown
            className={styles.groupChevron}
            data-open={!collapsed}
            size={14}
            aria-hidden="true"
          />
        </button>
      </h3>
      <div className={styles.groupBody} data-open={!collapsed}>
        <ul ref={listRef} id={listId} className={styles.entries} inert={collapsed}>
          {children}
        </ul>
      </div>
    </section>
  );
}

/** One date band per day. Entries arrive newest first; a day that reappears
 *  later in the list joins the band it already has (one key, one collapse
 *  state, one list), and nothing is reordered. */
function groupByDay(
  entries: AuditEntryView[],
): { key: string; heading: string; entries: AuditEntryView[] }[] {
  const groups = new Map<string, { key: string; heading: string; entries: AuditEntryView[] }>();
  for (const entry of entries) {
    const key = dayKey(entry.createdAt);
    const existing = groups.get(key);
    if (existing !== undefined) existing.entries.push(entry);
    else groups.set(key, { key, heading: fmtDayHeading(entry.createdAt), entries: [entry] });
  }
  return [...groups.values()];
}

/** Four dot tones for the row, by what the change touched. The dot is
 *  decoration — the row's label says the same thing in words. */
function toneFor(action: string): "locked" | "calculation" | "failed" | "structure" {
  if (action === "month_locked") return "locked";
  if (action === "run_failed") return "failed";
  if (action.startsWith("run_") || action.startsWith("offcycle") || action === "recovery_carried") {
    return "calculation";
  }
  return "structure";
}
