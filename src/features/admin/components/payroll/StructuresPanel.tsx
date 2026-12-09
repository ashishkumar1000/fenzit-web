import { Layers, Plus } from "lucide-react";
import { useLocation, useNavigate } from "react-router";
import { useId, useRef, useState } from "react";
import { fmtMoney } from "../../payrollFormat";
import { shiftMonth } from "../../extrasMath";
import type {
  FormulaNode,
  PayrollSettingsView,
  SalaryComponentView,
  SalaryStructureLineView,
  SalaryStructureView,
} from "../../payrollViews";
import { fmtDay, istFirstOfMonth, istToday } from "../../format";
import type { MemberRow } from "../../companyApi";
import { payOption, payRoster, useCallerId } from "../../payPickers";
import { Dropdown } from "../Dropdown";
import { TextInput } from "../../../../components/ui/TextInput";
import { InfoTip } from "./InfoTip";
import { DivisorCard } from "./DivisorCard";
import {
  editorFrom,
  StructureEditorCard,
  type EditorSaveState,
  type EditorState,
} from "./StructureEditor";
import styles from "./StructuresPanel.module.css";
import { LoadFailed } from "../LoadFailed";
import { EmptyState } from "../EmptyState";

/**
 * The Structures tab: the company's one divisor setting, then one employee's
 * effective-dated salary revisions — and, inside the same card, the editor
 * that saves or replaces one. The newest revision at or before a month's first
 * day governs that month's run. The editor body lives in StructureEditor.tsx.
 */

type SliceOf<T> = { ok: true; data: T } | { ok: false };

export function StructuresPanel({
  members,
  employee,
  structures,
  components,
  settings,
}: {
  members: SliceOf<MemberRow[]>;
  employee: MemberRow | null;
  structures: SliceOf<SalaryStructureView[]>;
  components: SliceOf<SalaryComponentView[]>;
  settings: SliceOf<PayrollSettingsView>;
}) {
  const navigate = useNavigate();
  const location = useLocation();
  const callerId = useCallerId();
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [saveState, setSaveState] = useState<EditorSaveState>("idle");
  const editorRef = useRef<HTMLDivElement | null>(null);
  const dateId = useId();

  /** Open the editor inside the card and bring the card's head into view: on a
   *  long revision list the button that opened it sits far down the page, and
   *  the picker row is the first thing the editor needs. Requested twice so
   *  the scroll waits for that first paint. */
  const openEditor = (next: EditorState): void => {
    setEditor(next);
    setSaveState("idle");
    const reduce =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        editorRef.current?.scrollIntoView?.({
          behavior: reduce ? "auto" : "smooth",
          block: "start",
        });
      });
    });
  };
  const roster = members.ok ? payRoster(members.data, callerId, (s) => s === "active") : [];
  const library = components.ok ? components.data : [];
  const activeComponents = library.filter((c) => c.active);
  const revisions = structures.ok ? structures.data : [];
  // The BE resolves the revision in force from the month's first day: a
  // revision dated the 5th is first used by the next run, so "Current" and
  // "Scheduled" are anchored there, not to the day the owner happens to look.
  const firstOfThisMonth = istFirstOfMonth();
  const byDate = [...revisions].sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom));
  const currentRevision = byDate.filter((r) => r.effectiveFrom <= firstOfThisMonth).at(-1) ?? null;
  // The card opens on the salary being paid now. Older and future revisions
  // are one pick away, so a long list never buries the number that matters.
  // A report row can name the revision it wants shown (`?revision=`); the
  // pick is read on mount, because the only links that carry it arrive from
  // another tab, where this card is not mounted yet.
  const [viewed, setViewed] = useState(() => ({
    employeeId: employee?.userId ?? "",
    from: new URLSearchParams(location.search).get("revision") ?? "",
  }));
  // A pick belongs to one employee: switching people must not land the card
  // on a date the next person happens to share.
  const viewingFrom = viewed.employeeId === employee?.userId ? viewed.from : "";
  const defaultRevision = currentRevision ?? byDate[0] ?? null;
  const viewing = byDate.find((r) => r.effectiveFrom === viewingFrom) ?? defaultRevision;
  // A raise copies the salary paid now; with nothing in force yet it copies
  // the first revision that will be paid, not the farthest one out.
  const revisionTemplate = currentRevision ?? byDate[0] ?? null;
  const stateOf = (revision: SalaryStructureView): "Current" | "Scheduled" | "Past" =>
    revision === currentRevision
      ? "Current"
      : revision.effectiveFrom > firstOfThisMonth
        ? "Scheduled"
        : "Past";
  const viewingState = viewing === null ? null : stateOf(viewing);
  /** The first month no revision is keyed to: the next month, unless the
   *  latest revision already governs it (its month, or the month after a
   *  mid-month date — the run's own month-start rule). Saving on an existing
   *  date would REPLACE that revision, not add one. */
  const nextRevisionStart = (): string => {
    const nextMonth = istFirstOfMonth(1).slice(0, 7);
    const latest = byDate.at(-1);
    if (latest === undefined) return `${nextMonth}-01`;
    const payMonth = latest.effectiveFrom.endsWith("-01")
      ? latest.effectiveFrom.slice(0, 7)
      : shiftMonth(latest.effectiveFrom.slice(0, 7), 1);
    const afterLatest = shiftMonth(payMonth, 1);
    return `${afterLatest > nextMonth ? afterLatest : nextMonth}-01`;
  };
  // The editor takes over the card's body. The picker stays: switching
  // employees is still one control away, and it discards the draft exactly as
  // it did when the editor was a card of its own.
  const editing = employee !== null && editor !== null && editor.employeeId === employee.userId;

  if (!members.ok || !components.ok) {
    return (
      <div className={styles.card}>
        <LoadFailed>We could not load the salary structures.</LoadFailed>
      </div>
    );
  }

  return (
    <div className={styles.stack}>
      <DivisorCard settings={settings} />
      <div className={styles.card}>
        <div className={styles.head}>
          <span className={styles.iconChip} aria-hidden="true">
            <Layers size={20} strokeWidth={1.75} />
          </span>
          <div className={styles.headText}>
            <div className={styles.titleRow}>
              <h2 className={styles.panelTitle}>Salary structure</h2>
              <InfoTip label="What does salary structure mean?" title="Salary structure">
                <span>
                  Set an employee's salary details and when they start. These details will be used
                  to calculate their monthly salary.
                </span>
              </InfoTip>
            </div>
          </div>
        </div>
        <div ref={editorRef} className={styles.pickerRow}>
          <div className={styles.picker}>
            <Dropdown
              label="Select Employee"
              hideLabel
              controlWidth="full"
              placeholder="Choose an employee…"
              searchPlaceholder="Search employee…"
              options={roster.map((m) => payOption(m, m.userId))}
              value={employee?.userId ?? ""}
              onChange={(value) => {
                setEditor(null);
                navigate(`/admin/company/payroll?tab=structures&employee=${value}`);
              }}
            />
          </div>
          {/* Who, and from when, on one line: the date is part of the edit,
              so it appears beside the picker only while the editor is open.
              Mid-save it is frozen (the request already carries it), and
              once saved the confirmation owns the date. */}
          {editing && structures.ok && editor && saveState !== "saved" ? (
            <div className={styles.startDate}>
              <TextInput
                id={dateId}
                label="Start Date"
                variant="floating"
                type="date"
                value={editor.effectiveFrom}
                disabled={saveState === "busy"}
                onChange={(value) => setEditor({ ...editor, effectiveFrom: value })}
              />
              <InfoTip label="When does the salary start?" title="Start Date">
                <span>
                  Choose when the new salary should start. Select the 1st to start this month. Any
                  later date means it starts next month.
                </span>
              </InfoTip>
            </div>
          ) : null}
        </div>
        <div className={styles.divider} aria-hidden="true" />
        {employee === null ? (
          <EmptyState
            art="setup"
            headingLevel={3}
            title="Please select an employee to see their salary details."
            description="Once saved, a salary structure will continue to apply until you save a new one."
          />
        ) : !structures.ok ? (
          <LoadFailed>{`We could not load the salary details for ${employee.name ?? "This employee"}.`}</LoadFailed>
        ) : editing ? (
          <StructureEditorCard
            key={employee.userId}
            editor={editor}
            setEditor={setEditor}
            employeeId={employee.userId}
            employeeName={employee.name ?? "No Name"}
            activeComponents={activeComponents}
            library={library}
            onSaveState={(state) => {
              setSaveState(state);
              // The just-saved revision is the one to show once the editor
              // closes — never the old salary it was copied from.
              if (state === "saved" && editor !== null) {
                setViewed({ employeeId: editor.employeeId, from: editor.effectiveFrom });
              }
            }}
          />
        ) : (
          <>
            <div className={styles.employeeRow}>
              <h3 className={styles.employeeName}>
                {employee.name ?? "No Name"} · {employee.employeeCode}
              </h3>
              {/* Once a structure exists, "add" is no longer the way in: the
                  salary is edited, or a later-dated revision is scheduled. */}
              {revisions.length === 0 ? (
                <button
                  type="button"
                  className={styles.addButton}
                  onClick={() =>
                    openEditor({
                      employeeId: employee.userId,
                      effectiveFrom: istToday(),
                      lines: [],
                    })
                  }
                >
                  Add Salary Structure
                </button>
              ) : null}
            </div>
            {revisions.length === 0 ? (
              <EmptyState
                art="setup"
                headingLevel={3}
                title="No salary structure has been added for this employee yet."
                description="Please add the first salary structure to start calculating their salary."
              />
            ) : (
              <div className={styles.revisionsSection}>
                <div className={styles.revisionsHead}>
                  <h4 className={styles.revisionsTitle}>Salary revisions</h4>
                  <div className={styles.revisionsActions}>
                    <button
                      type="button"
                      className={styles.addRevisionButton}
                      onClick={() => {
                        // A raise starts from what is paid now: copy the lines
                        // and let the owner change only what moved, from the
                        // next month the BE can first use.
                        const base =
                          revisionTemplate === null
                            ? null
                            : editorFrom(revisionTemplate, library, employee.userId);
                        openEditor({
                          employeeId: employee.userId,
                          effectiveFrom: nextRevisionStart(),
                          lines: base?.lines ?? [],
                        });
                      }}
                    >
                      <Plus size={16} strokeWidth={1.75} aria-hidden="true" />
                      Add revision
                    </button>
                    <InfoTip
                      label="What does Add revision do?"
                      title="Revise salary for next month"
                    >
                      <span>
                        Copies the salary paid now, so a raise changes only what moved. The new
                        salary starts from next month.
                      </span>
                    </InfoTip>
                  </div>
                </div>
                <p className={styles.revisionsHint}>
                  {currentRevision === null
                    ? `No salary is in force yet. The first revision starts on ${fmtDay(
                        byDate[0]?.effectiveFrom ?? istFirstOfMonth(1),
                      )}.`
                    : "Change the salary from a chosen month. Past and scheduled revisions are one pick away."}
                </p>
                {viewing === null ? null : (
                  <>
                    <div className={styles.revisionViewRow}>
                      <div className={styles.revisionPicker}>
                        <Dropdown
                          label="Revision"
                          hideLabel
                          controlWidth="full"
                          placeholder="Choose a revision"
                          searchPlaceholder="Search by date…"
                          options={[...byDate].reverse().map((revision) => ({
                            value: revision.effectiveFrom,
                            label: fmtDay(revision.effectiveFrom),
                            meta: stateOf(revision),
                          }))}
                          value={viewing.effectiveFrom}
                          onChange={(value) =>
                            setViewed({ employeeId: employee.userId, from: value })
                          }
                        />
                      </div>
                      <span
                        className={styles.revisionTag}
                        data-state={(viewingState ?? "current").toLowerCase()}
                      >
                        {viewingState}
                      </span>
                      {viewingState === "Past" ? null : (
                        <div className={styles.revisionsActions}>
                          <button
                            type="button"
                            className={styles.editButton}
                            onClick={() =>
                              openEditor(editorFrom(viewing, library, employee.userId))
                            }
                          >
                            Edit
                          </button>
                          <InfoTip label="What does Edit do?" title="Edit revision">
                            <span>
                              Updates the amounts from the same start date. The new amounts will
                              replace the old ones from that month onward.
                            </span>
                          </InfoTip>
                        </div>
                      )}
                    </div>
                    {viewingState === "Past" ? (
                      <p className={styles.revisionNote}>
                        This revision has been replaced, so it stays as a record. Edit the current
                        one to change what is paid now.
                      </p>
                    ) : null}
                    <RevisionLines revision={viewing} library={library} />
                  </>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

/** The revision card's line list, with the BE's resolved names and computed
 *  amounts. A structure that no longer evaluates simply shows no computed
 *  value — the stored configuration is still the truth. */
function RevisionLines({
  revision,
  library,
}: {
  revision: SalaryStructureView;
  library: SalaryComponentView[];
}) {
  const names = new Map(library.map((c) => [c.id, c.name] as const));
  return (
    <div className={styles.tableWrap}>
      <table className={styles.linesTable}>
        <thead>
          <tr>
            <th scope="col">Salary component</th>
            <th scope="col">How it is calculated</th>
            <th scope="col" className={styles.moneyCell}>
              Amount
            </th>
          </tr>
        </thead>
        <tbody>
          {revision.lines.map((line) => (
            <tr key={line.componentId}>
              <td>{line.componentName}</td>
              <td>{lineDescription(line, names)}</td>
              <td className={styles.computedCell}>{lineMoney(line)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** The money the row shows: the computed value when the BE sent one, else the
 *  stored fixed amount — a line that no longer evaluates still says how much
 *  it is worth. */
function lineMoney(line: SalaryStructureLineView): string {
  if (line.computedAmount !== undefined) return fmtMoney(line.computedAmount);
  if (typeof line.amount === "string") return fmtMoney(line.amount);
  return "—";
}

function lineDescription(line: SalaryStructureLineView, names: Map<string, string>): string {
  // A fixed line's "calculation" is its own amount: naming the method here
  // keeps the money in the Amount column only, where the eye looks for it.
  if (typeof line.amount === "string") return "Fixed amount";
  if (line.formula !== undefined && line.formula !== null) {
    return describeFormula(line.formula, names);
  }
  return "—";
}

/** A short plain-English read of an AST — the shapes the builder emits read
 *  naturally; deeper ones (not offered here) degrade to their structure. */
export function describeFormula(node: FormulaNode, names: Map<string, string>): string {
  switch (node.kind) {
    case "component":
      return names.get(node.componentId) ?? "a component";
    case "const":
      return fmtMoney(node.value.toFixed(2));
    case "percent-of":
      return `${trimPercent(node.percent)}% of ${describeFormula(node.of, names)}`;
    case "binary":
      return `${describeFormula(node.left, names)} ${node.op} ${describeFormula(node.right, names)}`;
    default:
      return "—";
  }
}

function trimPercent(percent: number): string {
  return String(Number(percent.toFixed(2)));
}
