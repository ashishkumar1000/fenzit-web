import { Layers, Plus } from "lucide-react";
import { useBlocker, useLocation, useNavigate } from "react-router";
// One effect: it clears the leave-once flag once the address it exempted has
// actually changed. UI lifecycle only — no data is read or synced here.
// eslint-disable-next-line @typescript-eslint/no-restricted-imports -- UI lifecycle only
import { useEffect, useId, useRef, useState } from "react";
import { useUnsavedWarning } from "../../../../hooks/useUnsavedWarning";
import { UnsavedDialog } from "../../../../components/ui/UnsavedDialog";
import { fmtMoney } from "../../payrollFormat";
import { isDraftChanged } from "./structureDraft";
import { shiftMonth, totalMonthly } from "../../extrasMath";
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
import { TableScroll } from "../Table";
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
  /** The draft the editor was opened from: the stored revision for that date,
   *  or the copy a new revision started from. Whatever differs from it is the
   *  owner's unsaved work. */
  const [baseline, setBaseline] = useState<EditorState | null>(null);
  const [saveState, setSaveState] = useState<EditorSaveState>("idle");
  /** A different employee waiting behind the "discard?" question. */
  const [pendingEmployee, setPendingEmployee] = useState<string | null>(null);
  /** Cancel clicked on a dirty editor, waiting behind the same question. */
  const [pendingEditorClose, setPendingEditorClose] = useState(false);
  const editorRef = useRef<HTMLDivElement | null>(null);
  const stripRef = useRef<HTMLFieldSetElement | null>(null);
  /** Set for the picker's own `navigate()`, so the blocker does not read the
   *  draft as still dirty: its function is the previous render's copy. */
  const leavingRef = useRef(false);
  const dateId = useId();
  const revisionId = useId();

  /** Open the editor inside the card and bring the card's head into view: on a
   *  long revision list the button that opened it sits far down the page, and
   *  the picker row is the first thing the editor needs. Requested twice so
   *  the scroll waits for that first paint. */
  const openEditor = (next: EditorState): void => {
    setEditor(next);
    setBaseline(next);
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
  /** What the editor would submit, against what it was opened from: the tab
   *  strip, the picker and a reload must all stop throwing it away silently.
   *  A saved draft is not unsaved work — the revision now holds those values. */
  const dirty =
    editor !== null &&
    baseline !== null &&
    saveState !== "saved" &&
    isDraftChanged(editor, baseline);
  useUnsavedWarning(dirty);
  // Tab links are plain route navigations (`?tab=…`), as are the revision
  // links, so this one guard covers the whole strip; the save's own
  // revalidation names the same address and is not a move.
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      dirty &&
      !leavingRef.current &&
      (currentLocation.pathname !== nextLocation.pathname ||
        currentLocation.search !== nextLocation.search),
  );
  useEffect(() => {
    leavingRef.current = false;
  }, [location.pathname, location.search]);

  /** Throw the draft away on purpose, then move. */
  const discardDraft = (): void => {
    setEditor(null);
    setBaseline(null);
    setSaveState("idle");
    setPendingEditorClose(false);
  };
  const requestCloseEditor = (): void => {
    if (dirty) {
      setPendingEditorClose(true);
      return;
    }
    discardDraft();
  };
  const openEmployee = (userId: string): void => {
    discardDraft();
    leavingRef.current = true;
    navigate(`/admin/company/payroll?tab=structures&employee=${userId}`);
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
  /** The order the strip reads in: the salary in force first (what the card
   *  opens on, so it is never scrolled off), then the raises still to come,
   *  then history from newest to oldest. */
  const stripOrder = [
    ...byDate.filter((revision) => stateOf(revision) === "Current"),
    ...byDate.filter((revision) => stateOf(revision) === "Scheduled"),
    ...byDate.filter((revision) => stateOf(revision) === "Past").reverse(),
  ];
  /** What the viewed revision pays, through the same helper the employee
   *  profile reads. Null when any line cannot be priced, so the card says it
   *  does not know instead of printing a partial total. */
  const total = viewing === null || viewing.lines.length === 0 ? null : totalMonthly(viewing.lines);
  const viewingGross = total === null ? null : total.toFixed(2);
  const chosenFrom = viewing?.effectiveFrom ?? null;

  /** A report row can link straight to a revision that sits off the right of
   *  an overflowing strip: bring the chosen block into view inside the strip
   *  only, so the page itself never moves on load. UI lifecycle only. */
  useEffect(() => {
    const strip = stripRef.current;
    const chosen = strip?.querySelector<HTMLInputElement>("input:checked");
    if (!strip || !chosen) return;
    const block = chosen.getBoundingClientRect();
    const view = strip.getBoundingClientRect();
    if (block.left < view.left) strip.scrollLeft -= view.left - block.left + 8;
    else if (block.right > view.right) strip.scrollLeft += block.right - view.right + 8;
  }, [chosenFrom]);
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
  // employees is still one control away, and a draft in progress is asked
  // about before it goes.
  const editing = employee !== null && editor !== null && editor.employeeId === employee.userId;

  /** The one question every discard path asks, worded for what is being left. */
  const unsavedCopy = (leaving: string): string =>
    `The salary details you typed${employee === null ? "" : ` for ${employee.name ?? "this employee"}`} are not saved. If you ${leaving}, they are lost.`;
  const unsavedDialog =
    blocker.state === "blocked" ? (
      <UnsavedDialog
        title="Discard unsaved changes?"
        body={unsavedCopy("leave this tab")}
        leaveLabel="Discard"
        stayLabel="Keep editing"
        onStay={() => blocker.reset()}
        onLeave={() => {
          // Resume the held move BEFORE clearing the draft: clearing it makes
          // the blocker's predicate false, the router resets the pending move,
          // and the "Discard" answer then goes nowhere.
          leavingRef.current = true;
          blocker.proceed();
          discardDraft();
        }}
      />
    ) : pendingEmployee !== null ? (
      <UnsavedDialog
        title="Discard unsaved changes?"
        body={unsavedCopy("switch employee")}
        leaveLabel="Discard"
        stayLabel="Keep editing"
        onStay={() => setPendingEmployee(null)}
        onLeave={() => {
          const next = pendingEmployee;
          setPendingEmployee(null);
          openEmployee(next);
        }}
      />
    ) : pendingEditorClose ? (
      <UnsavedDialog
        title="Discard unsaved changes?"
        body={unsavedCopy("close the editor")}
        leaveLabel="Discard"
        stayLabel="Keep editing"
        onStay={() => setPendingEditorClose(false)}
        onLeave={discardDraft}
      />
    ) : null;

  if (!members.ok || !components.ok) {
    return (
      <div className={styles.card}>
        <LoadFailed>We could not load the salary structures.</LoadFailed>
        {/* A draft can be open when a revalidation drops the reads: the move
            the blocker stopped still needs its answer. */}
        {unsavedDialog}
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
                if (value === (employee?.userId ?? "")) return;
                // Eight typed amounts are not worth losing to a stray pick.
                if (dirty) {
                  setPendingEmployee(value);
                  return;
                }
                openEmployee(value);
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
            onCancel={requestCloseEditor}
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
                    <fieldset ref={stripRef} className={styles.revisionStrip}>
                      <legend className={styles.srOnly}>Choose a salary revision</legend>
                      {stripOrder.map((revision) => {
                        const state = stateOf(revision);
                        return (
                          <label
                            key={revision.effectiveFrom}
                            className={styles.stripItem}
                            data-state={state.toLowerCase()}
                          >
                            <input
                              type="radio"
                              name={`${revisionId}-revision`}
                              className={styles.stripRadio}
                              checked={viewing.effectiveFrom === revision.effectiveFrom}
                              onChange={() =>
                                setViewed({
                                  employeeId: employee.userId,
                                  from: revision.effectiveFrom,
                                })
                              }
                              aria-label={`${fmtDay(revision.effectiveFrom)}, ${state}`}
                            />
                            <span className={styles.stripDate}>
                              {fmtDay(revision.effectiveFrom)}
                            </span>
                            <span className={styles.revisionTag} data-state={state.toLowerCase()}>
                              {state}
                            </span>
                          </label>
                        );
                      })}
                    </fieldset>
                    <div className={styles.revisionHead}>
                      <div className={styles.revisionHeadText}>
                        <p className={styles.grossHeadline}>
                          {viewingGross === null
                            ? "This salary does not add up."
                            : `${fmtMoney(viewingGross)} monthly gross`}
                        </p>
                        <p className={styles.revisionMeta}>
                          {viewingState === "Scheduled" ? "Starts from" : "In force from"}{" "}
                          {fmtDay(viewing.effectiveFrom)}
                          {employee.employeeCode === null ? "" : ` · ${employee.employeeCode}`}
                        </p>
                      </div>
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
      {unsavedDialog}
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
    <TableScroll label="Salary structure lines table" className={styles.tableWrap}>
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
    </TableScroll>
  );
}

function lineMoney(line: SalaryStructureLineView): string {
  if (line.computedAmount !== undefined && line.computedAmount.trim() !== "") {
    return fmtMoney(line.computedAmount);
  }
  if (typeof line.amount === "string" && line.amount.trim() !== "") return fmtMoney(line.amount);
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
