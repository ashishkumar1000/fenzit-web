import { useFetcher } from "react-router";
// Two UI-lifecycle effects: the focus handoff after a deleted row, and the
// save state the panel's start date follows. No data is read or synced here.
// eslint-disable-next-line @typescript-eslint/no-restricted-imports -- UI lifecycle only
import { useEffect, useId, useRef, useState } from "react";
import { Trash2 } from "lucide-react";
import type { adminPayrollAction } from "../../payrollAction";
import { fmtMoney, normalizeMoney, normalizePercent } from "../../payrollFormat";
import type { FormulaNode, SalaryComponentView, SalaryStructureView } from "../../payrollViews";
import { fmtDay } from "../../format";
import { Dropdown } from "../Dropdown";
import { describeFormula } from "./StructuresPanel";
import { useStructurePreview } from "./useStructurePreview";
import { Spinner } from "../../../../components/ui/Spinner";
import { TextInput } from "../../../../components/ui/TextInput";
import styles from "./StructureEditor.module.css";

/**
 * The structure editor card (the Structures tab's second card): the dated
 * revision the owner is building, one line per component. A same-date save
 * REPLACES that dated row — the BE's full-envelope contract, so the editor
 * always submits the complete line set it shows. The builder emits the two
 * AST shapes the house formulas need — "X% of a component" and that
 * plus/minus a flat amount; deeper ASTs validate on the BE but are not
 * offered here yet — and a stored deep formula shows as a caption so the
 * owner replaces it knowingly.
 *
 * The save row shows the monthly gross these lines add up to, and each row its
 * own computed amount — both priced by the BE (`previewStructure`), never
 * worked out here, so the figure the owner commits is the figure the run will
 * use. An unfinished draft sends nothing and shows Save's own reason; a failed
 * preview says so and leaves Save alone.
 */

export interface EditorLine {
  componentId: string;
  /** The name the BE resolved for the stored line — the editor's fallback
   *  label when the component is no longer in the library read. */
  componentName?: string;
  /** "pinned" = the component is inactive; the BE refuses the line, so the
   *  owner reactivates it or removes it. */
  mode: "amount" | "formula" | "pinned";
  amount: string;
  percent: string;
  ofComponentId: string;
  adjust: "" | "+" | "-";
  adjustValue: string;
  original?: { amount?: string; formula?: FormulaNode };
  /** A stored formula the builder cannot express — shown as a caption so
   *  the owner replaces it knowingly instead of staring at an empty box. */
  storedFormula?: FormulaNode;
}

export interface EditorState {
  /** The employee the editor was opened for. The panel only renders and
   *  saves this state while the URL still names the same employee — a
   *  Back/Forward or pasted URL can otherwise submit employee B's id with
   *  employee A's lines. */
  employeeId: string;
  effectiveFrom: string;
  lines: EditorLine[];
}

export function editorFrom(
  revision: SalaryStructureView,
  library: SalaryComponentView[],
  employeeId: string,
): EditorState {
  const activeIds = new Set(library.filter((c) => c.active).map((c) => c.id));
  return {
    employeeId,
    effectiveFrom: revision.effectiveFrom,
    lines: revision.lines.map((line) => {
      const amount = typeof line.amount === "string" ? line.amount : "";
      if (!activeIds.has(line.componentId)) {
        return {
          componentId: line.componentId,
          componentName: line.componentName,
          mode: "pinned" as const,
          amount: "",
          percent: "",
          ofComponentId: "",
          adjust: "" as const,
          adjustValue: "",
          original: {
            ...(amount !== "" ? { amount } : {}),
            ...(line.formula ? { formula: line.formula } : {}),
          },
        };
      }
      const built = buildFromFormula(line.formula);
      if (built !== null) {
        return {
          componentId: line.componentId,
          componentName: line.componentName,
          mode: "formula" as const,
          amount: "",
          percent: built.percent,
          ofComponentId: built.ofComponentId,
          adjust: built.adjust,
          adjustValue: built.adjustValue,
        };
      }
      return {
        componentId: line.componentId,
        componentName: line.componentName,
        mode: "amount" as const,
        amount,
        percent: "",
        ofComponentId: "",
        adjust: "" as const,
        adjustValue: "",
        storedFormula: line.formula ?? undefined,
      };
    }),
  };
}

/** Recognise the builder's two shapes in a stored AST so an edit round-trips
 *  through the same controls. Anything deeper reads as a formula the owner
 *  can replace (the revision itself is untouched until they save). */
function buildFromFormula(
  node: FormulaNode | null | undefined,
): { percent: string; ofComponentId: string; adjust: "" | "+" | "-"; adjustValue: string } | null {
  if (node === undefined || node === null) return null;
  if (node.kind === "percent-of" && node.of.kind === "component") {
    return {
      percent: trimPercentOf(node.percent),
      ofComponentId: node.of.componentId,
      adjust: "",
      adjustValue: "",
    };
  }
  if (
    node.kind === "binary" &&
    (node.op === "+" || node.op === "-") &&
    node.left.kind === "percent-of" &&
    node.left.of.kind === "component" &&
    node.right.kind === "const"
  ) {
    return {
      percent: trimPercentOf(node.left.percent),
      ofComponentId: node.left.of.componentId,
      adjust: node.op,
      adjustValue: String(Number(node.right.value.toFixed(2))),
    };
  }
  return null;
}

function trimPercentOf(percent: number): string {
  return String(Number(percent.toFixed(2)));
}

/** What the editor's save is doing, for the panel that now renders the start
 *  date beside the picker: mid-save the date must not change, and once saved
 *  the confirmation owns the date, so the input goes away. */
export type EditorSaveState = "idle" | "busy" | "saved";

export function StructureEditorCard({
  editor,
  setEditor,
  employeeId,
  employeeName,
  activeComponents,
  library,
  onSaveState,
  onCancel,
}: {
  editor: EditorState;
  setEditor: (next: EditorState | null) => void;
  employeeId: string;
  employeeName: string;
  activeComponents: SalaryComponentView[];
  library: SalaryComponentView[];
  onSaveState?: (state: EditorSaveState) => void;
  /** The panel owns the unsaved-draft guard, so Cancel asks it first. */
  onCancel?: () => void;
}) {
  const fetcher = useFetcher<typeof adminPayrollAction>();
  const titleId = useId();
  const busy = fetcher.state !== "idle";
  /** Each row's delete control, so removing one can hand focus to the row
   *  that takes its place instead of dropping it to the document. */
  const deleteButtons = useRef(new Map<string, HTMLButtonElement>());
  const [focusAfterRemove, setFocusAfterRemove] = useState<
    { kind: "line"; componentId: string } | { kind: "add" } | null
  >(null);
  /** The sentence the live region reads, with a key so deleting the same
   *  component twice still produces a DOM change to announce. */
  const [removedNotice, setRemovedNotice] = useState({ key: 0, text: "" });
  const lineListRef = useRef<HTMLDivElement>(null);
  const addButtonRef = useRef<HTMLButtonElement>(null);
  const result =
    typeof fetcher.data === "object" && fetcher.data !== null && "kind" in fetcher.data
      ? (fetcher.data as { kind: string; state: string; message?: string })
      : null;
  const saved = result?.state === "done";
  const error = result?.state === "error" ? (result.message ?? "") : "";
  const names = new Map(library.map((c) => [c.id, c.name] as const));

  const saveState: EditorSaveState = saved ? "saved" : busy ? "busy" : "idle";
  // Told, not inferred: the start date lives in the panel now, and it must
  // follow what this form is doing.
  useEffect(() => {
    onSaveState?.(saveState);
  }, [saveState, onSaveState]);

  const usedIds = new Set(editor.lines.map((line) => line.componentId));
  const addable = activeComponents.filter((c) => !usedIds.has(c.id));

  const update = (index: number, patch: Partial<EditorLine>): void => {
    setEditor({
      ...editor,
      lines: editor.lines.map((line, i) => (i === index ? { ...line, ...patch } : line)),
    });
  };

  /** Removing a row takes away the very control that was clicked, so focus
   *  goes to the row that takes its place — never to `<body>`, where a
   *  keyboard user would have to start again. The polite line says what
   *  left, because the surviving button on its own does not. */
  const removeLine = (index: number): void => {
    const removed = editor.lines[index];
    if (removed === undefined) return;
    const remaining = editor.lines.filter((_, i) => i !== index);
    // A builder formula can point at the removed component as its base; left
    // alone its picker would blank while the save still carried the base.
    // Clearing it makes the row ask again. A stored formula the builder
    // cannot express is left untouched: the backend refuses a save that
    // names a component outside the structure, and rewriting the owner's
    // formula for them would be worse.
    const detached = remaining.map((line) =>
      line.ofComponentId === removed.componentId ? { ...line, ofComponentId: "" } : line,
    );
    const neighbour = detached[index] ?? detached[index - 1] ?? null;
    const label = names.get(removed.componentId) ?? removed.componentName ?? "Component";
    deleteButtons.current.delete(removed.componentId);
    setEditor({ ...editor, lines: detached });
    setFocusAfterRemove(
      neighbour === null ? { kind: "add" } : { kind: "line", componentId: neighbour.componentId },
    );
    // The save hint already reads "add a component before saving" when the
    // list is empty, so the removal sentence leaves the consequence to it.
    setRemovedNotice((previous) => ({
      key: previous.key + 1,
      text:
        detached.length === 0 ? `${label} removed.` : `${label} removed. ${detached.length} left.`,
    }));
  };

  // Focus handoff only (see the import for why it is disabled there). Runs
  // after the list has re-rendered, so its target is mounted.
  useEffect(() => {
    if (focusAfterRemove === null) return;
    if (focusAfterRemove.kind === "line") {
      (deleteButtons.current.get(focusAfterRemove.componentId) ?? lineListRef.current)?.focus();
    } else {
      (addButtonRef.current ?? lineListRef.current)?.focus();
    }
    setFocusAfterRemove(null);
  }, [focusAfterRemove]);

  const addLine = (componentId: string): void => {
    if (componentId === "") return;
    setEditor({
      ...editor,
      lines: [
        ...editor.lines,
        {
          componentId,
          mode: "amount",
          amount: "",
          percent: "",
          ofComponentId: "",
          adjust: "",
          adjustValue: "",
        },
      ],
    });
  };

  /** The exact lines the save will carry — the editor shows everything that
   *  goes on the wire, and `null` means a line is still unfinished. */
  const linesJson = (): string | null => {
    const lines: Array<{ componentId: string; amount?: string; formula?: FormulaNode }> = [];
    for (const line of editor.lines) {
      if (line.mode === "pinned") {
        if (line.original === undefined) return null;
        lines.push({ componentId: line.componentId, ...line.original });
        continue;
      }
      if (line.mode === "amount") {
        const amount = normalizeMoney(line.amount);
        if (amount === null) {
          // An empty Amount on a line that carries a stored formula keeps
          // that formula unchanged — replacement is an explicit act. A typed
          // but invalid amount must block Save rather than silently keeping
          // the old formula.
          if (line.storedFormula !== undefined && line.amount.trim() === "") {
            lines.push({ componentId: line.componentId, formula: line.storedFormula });
            continue;
          }
          return null;
        }
        lines.push({ componentId: line.componentId, amount });
        continue;
      }
      const percent = normalizePercent(line.percent);
      if (percent === null || line.ofComponentId === "") return null;
      const base: FormulaNode = {
        kind: "percent-of",
        percent,
        of: { kind: "component", componentId: line.ofComponentId },
      };
      if (line.adjust === "") {
        lines.push({ componentId: line.componentId, formula: base });
        continue;
      }
      const value = normalizeMoney(line.adjustValue);
      if (value === null) return null;
      lines.push({
        componentId: line.componentId,
        formula: {
          kind: "binary",
          op: line.adjust,
          left: base,
          right: { kind: "const", value: Number(value) },
        },
      });
    }
    return JSON.stringify(lines);
  };

  const json = linesJson();
  const dateValid = /^\d{4}-\d{2}-\d{2}$/.test(editor.effectiveFrom);
  const startLabel = dateValid ? fmtDay(editor.effectiveFrom) : "the date you pick";
  const ready = dateValid && editor.lines.length > 0 && json !== null;

  // What these exact lines pay, priced by the BE: the figure the owner is
  // about to commit. Asked only while Save is possible, so an unfinished
  // draft shows Save's own reason instead of a request.
  const preview = useStructurePreview(employeeId, ready ? json : null);
  const previewView = preview.status === "ready" ? preview.view : null;
  const gross = previewView === null ? null : previewView.monthlyGross;
  const amounts =
    previewView === null
      ? null
      : new Map(previewView.lines.map((line) => [line.componentId, line.computedAmount] as const));

  // Why Save is disabled, named per component and per gap: a generic sentence
  // sends the reader hunting, and "enter an amount" is wrong when the piece
  // that is missing is the component a percentage is taken of.
  const gaps: Array<{ need: string; names: string[] }> = [];
  const need = (gap: string, line: EditorLine): void => {
    const name = names.get(line.componentId) ?? line.componentName ?? "a component";
    const group = gaps.find((entry) => entry.need === gap);
    if (group) group.names.push(name);
    else gaps.push({ need: gap, names: [name] });
  };
  for (const line of editor.lines) {
    if (line.mode === "pinned") {
      if (line.original === undefined) need("restore the details for", line);
    } else if (line.mode === "amount") {
      if (
        normalizeMoney(line.amount) === null &&
        (line.storedFormula === undefined || line.amount.trim() !== "")
      ) {
        need("enter an amount for", line);
      }
    } else if (normalizePercent(line.percent) === null) {
      need("enter a percentage for", line);
    } else if (line.ofComponentId === "") {
      need("choose a base for", line);
    } else if (line.adjust !== "" && normalizeMoney(line.adjustValue) === null) {
      need("enter the adjustment amount for", line);
    }
  }
  const gapClause = gaps.map(({ need: verb, names }) => `${verb} ${listOf(names)}`).join(", and ");
  const saveReason =
    editor.lines.length === 0
      ? "Add at least one salary component before saving."
      : !dateValid
        ? "Pick a start date before saving."
        : gaps.length > 0
          ? `${gapClause.charAt(0).toUpperCase()}${gapClause.slice(1)} before saving.`
          : "";

  if (saved) {
    return (
      <div className={styles.editorBody}>
        <h3 className={styles.panelTitle}>Salary Structure Saved</h3>
        <p className={styles.savedMark} role="status">
          {`${employeeName}'s new salary structure will start from ${startLabel}.\nClose this form to see it in the revisions list.`}
        </p>
        <div className={styles.editorActions}>
          <button type="button" className={styles.saveButton} onClick={() => setEditor(null)}>
            Done
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.editorBody}>
      {/* The card's heading and the picker already name the employee on screen,
          so the region's own heading is for screen readers and names whose
          salary it is; the summary line leads it visually. */}
      <h3 className={styles.srOnly}>{employeeName}&rsquo;s salary details</h3>
      <div className={styles.effectiveNote}>
        <ul className={styles.effectiveCopy}>
          <li className={styles.point}>
            Starts from <strong className={styles.emphasis}>{startLabel}</strong>.
          </li>
          <li className={styles.point}>
            Saving again with the same date will{" "}
            <strong className={styles.emphasis}>replace the old details</strong>.
          </li>
          <li className={styles.point}>
            A different date will <strong className={styles.emphasis}>add new details</strong>.
          </li>
        </ul>
      </div>
      <div className={styles.editorGrid}>
        {addable.length > 0 ? (
          <div className={styles.addRow}>
            <Dropdown
              label="Add a component"
              hideLabel
              controlWidth="full"
              buttonRef={addButtonRef}
              placeholder="Add a component…"
              searchPlaceholder="Search components…"
              options={addable.map((component) => ({
                value: component.id,
                // The flag names which one is Basic; a component whose own
                // name already says it does not need to say it twice.
                label:
                  component.isBasic && !/basic/i.test(component.name)
                    ? `${component.name} (Basic Salary)`
                    : component.name,
              }))}
              value=""
              onChange={(value) => {
                if (value !== "") addLine(value);
              }}
            />
          </div>
        ) : null}
        <div
          ref={lineListRef}
          className={styles.lineList}
          role="group"
          aria-label="Salary components"
          tabIndex={-1}
        >
          {editor.lines.map((line, index) => {
            const component = library.find((c) => c.id === line.componentId);
            // The percent-of base must be a line the BE can evaluate — a
            // pinned (inactive) component would be refused outright.
            const others = editor.lines.filter(
              (_, i) => i !== index && editor.lines[i].mode !== "pinned",
            );
            const lineLabel = component?.name ?? line.componentName ?? "Component";
            // The BE's number for this line, when it has answered for this
            // draft. No answer yet stays blank rather than reading as ₹0.00.
            const lineAmount = amounts?.get(line.componentId) ?? null;
            return (
              <div key={line.componentId} className={styles.lineRow}>
                <span className={styles.lineName}>{lineLabel}</span>
                {line.mode === "pinned" ? (
                  <span className={styles.pinnedNote}>
                    {
                      "This salary component is turned off.\nPlease turn it on again or remove it from this salary structure."
                    }
                  </span>
                ) : (
                  <span className={styles.lineBody}>
                    {line.mode === "amount" && line.storedFormula !== undefined ? (
                      <span className={styles.pinnedNote}>
                        {`This component already has a saved calculation: ${describeFormula(line.storedFormula, names)}.\nLeave the Amount field empty to keep the existing calculation.\nEnter a new amount if you want to replace it.`}
                      </span>
                    ) : null}
                    <span className={styles.lineControls}>
                      <span
                        className={styles.modes}
                        role="radiogroup"
                        aria-label={`${lineLabel} calculation`}
                      >
                        <label className={styles.modeLabel}>
                          <input
                            className={styles.modeRadio}
                            type="radio"
                            name={`${titleId}-mode-${index}`}
                            checked={line.mode === "amount"}
                            onChange={() => update(index, { mode: "amount" })}
                          />
                          Fixed amount
                        </label>
                        <label className={styles.modeLabel}>
                          <input
                            className={styles.modeRadio}
                            type="radio"
                            name={`${titleId}-mode-${index}`}
                            checked={line.mode === "formula"}
                            onChange={() => update(index, { mode: "formula" })}
                          />
                          Percentage
                        </label>
                      </span>
                      {line.mode === "amount" ? (
                        <span className={styles.amountField}>
                          <TextInput
                            id={`${titleId}-amount-${index}`}
                            label={`${lineLabel} amount`}
                            hideLabel
                            inputMode="decimal"
                            value={line.amount}
                            onChange={(value) => update(index, { amount: value })}
                            placeholder="20000.00"
                            maxLength={16}
                          />
                        </span>
                      ) : (
                        <span className={styles.formulaControls}>
                          <span className={styles.percentField}>
                            <TextInput
                              id={`${titleId}-pct-${index}`}
                              label={`${lineLabel} percentage`}
                              hideLabel
                              inputMode="decimal"
                              value={line.percent}
                              onChange={(value) => update(index, { percent: value })}
                              placeholder="40"
                              maxLength={6}
                            />
                          </span>
                          <span className={styles.formulaWord}>% of</span>
                          <span className={styles.baseField}>
                            <Dropdown
                              label={`Percent of component for ${lineLabel}`}
                              hideLabel
                              controlWidth="full"
                              placeholder="Choose component…"
                              searchPlaceholder="Search components…"
                              options={[
                                // The native select this replaced carried an
                                // empty option, which was the only way to take
                                // back a base picked by mistake.
                                ...(line.ofComponentId === ""
                                  ? []
                                  : [{ value: "", label: "Clear the base" }]),
                                ...others.map((other) => ({
                                  value: other.componentId,
                                  label: names.get(other.componentId) ?? "Component",
                                })),
                              ]}
                              noMatchText={() =>
                                others.length === 0
                                  ? "Add another component above to use as a base."
                                  : "No matching component."
                              }
                              value={line.ofComponentId}
                              onChange={(value) => update(index, { ofComponentId: value })}
                            />
                          </span>
                          <span className={styles.adjustField}>
                            <Dropdown
                              label={`Adjustment for ${lineLabel}`}
                              hideLabel
                              controlWidth="full"
                              options={[
                                { value: "", label: "No change" },
                                { value: "+", label: "Add a fixed amount" },
                                { value: "-", label: "Subtract a fixed amount" },
                              ]}
                              value={line.adjust}
                              onChange={(value) =>
                                update(index, { adjust: value as "" | "+" | "-" })
                              }
                            />
                          </span>
                          {line.adjust !== "" ? (
                            <TextInput
                              id={`${titleId}-adj-${index}`}
                              label={`${lineLabel} extra amount`}
                              hideLabel
                              inputMode="decimal"
                              value={line.adjustValue}
                              onChange={(value) => update(index, { adjustValue: value })}
                              placeholder="1000.00"
                              maxLength={16}
                            />
                          ) : null}
                        </span>
                      )}
                    </span>
                  </span>
                )}
                {/* The row's own figure, so a wrong line is visible before the
                    save rather than after it. A labelled, quiet caption under
                    the controls: it is a result, not a field. */}
                {lineAmount === null ? null : (
                  <span className={styles.lineAmount}>
                    <span className={styles.srOnly}>{`${lineLabel} monthly amount`}</span>
                    <span>{fmtMoney(lineAmount)}</span>
                  </span>
                )}
                <button
                  type="button"
                  ref={(node) => {
                    if (node === null) deleteButtons.current.delete(line.componentId);
                    else deleteButtons.current.set(line.componentId, node);
                  }}
                  className={styles.deleteButton}
                  aria-label={`Remove ${lineLabel}`}
                  title={`Remove ${lineLabel}`}
                  // The PUT already carries this row; removing it now would
                  // save a line the owner no longer sees.
                  disabled={busy}
                  onClick={() => removeLine(index)}
                >
                  <Trash2 size={16} aria-hidden="true" />
                </button>
              </div>
            );
          })}
        </div>
        {/* Always mounted, like the save hint: a live region that appears
            together with its sentence is not announced. Focus has moved to a
            surviving row (or the add control when the list emptied), so the
            sentence says what left. */}
        <p className={styles.srOnly} role="status">
          <span key={removedNotice.key}>{removedNotice.text}</span>
        </p>
        {error !== "" ? (
          <p className={styles.errorLine} role="alert">
            {error}
          </p>
        ) : null}
        {/* Always mounted: a live region that appears with its message is not
            announced. It is empty whenever Save is enabled. */}
        <p className={styles.saveBlocked} id={`${titleId}-blocked`} role="status">
          {saveReason}
        </p>
        {/* The save row: what the draft pays, beside the button that commits
            it. Always mounted, so the figure is announced when it lands and
            the row does not jump as it arrives; empty while Save is blocked,
            because the reason above already says why nothing can be priced. */}
        <div className={styles.saveRow}>
          <p className={styles.grossLine} role="status">
            {ready ? (
              <>
                <span className={styles.grossLabel}>Monthly gross</span>
                {gross !== null ? (
                  <span className={styles.grossFigure}>{fmtMoney(gross)}</span>
                ) : preview.status === "failed" ? (
                  <span className={styles.grossNote}>
                    We could not work out the monthly gross yet.
                  </span>
                ) : (
                  <span className={styles.grossNote}>
                    <Spinner size={12} />
                    <span>Working it out…</span>
                  </span>
                )}
              </>
            ) : null}
          </p>
          <div className={styles.editorActions}>
            <button
              type="button"
              className={styles.quietButton}
              onClick={() => (onCancel ? onCancel() : setEditor(null))}
              disabled={busy}
            >
              Cancel
            </button>
            <fetcher.Form method="post" className={styles.saveForm}>
              <input type="hidden" name="intent" value="structure-save" />
              <input type="hidden" name="userId" value={employeeId} />
              <input type="hidden" name="effectiveFrom" value={editor.effectiveFrom} />
              <input type="hidden" name="lines" value={json ?? ""} />
              <button
                type="submit"
                className={styles.saveButton}
                disabled={busy || !ready}
                aria-describedby={saveReason !== "" ? `${titleId}-blocked` : undefined}
              >
                {busy ? <Spinner size={13} /> : null}
                {busy ? "Saving…" : "Save Salary Structure"}
              </button>
            </fetcher.Form>
          </div>
        </div>
      </div>
    </div>
  );
}

/** "A", "A and B", "A, B and C" — the house voice, not a comma splice. */
function listOf(items: string[]): string {
  if (items.length <= 1) return items[0] ?? "";
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}
