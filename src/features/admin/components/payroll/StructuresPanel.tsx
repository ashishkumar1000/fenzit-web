import { Layers } from "lucide-react";
import { useNavigate } from "react-router";
import { useRef, useState } from "react";
import { fmtMoney } from "../../payrollFormat";
import type {
  FormulaNode,
  PayrollSettingsView,
  SalaryComponentView,
  SalaryStructureLineView,
  SalaryStructureView,
} from "../../payrollViews";
import { istToday } from "../../format";
import type { MemberRow } from "../../companyApi";
import { payOption, payRoster, useCallerId } from "../../payPickers";
import { Dropdown } from "../Dropdown";
import { InfoTip } from "./InfoTip";
import { DivisorCard } from "./DivisorCard";
import { editorFrom, StructureEditorCard, type EditorState } from "./StructureEditor";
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
  const callerId = useCallerId();
  const [editor, setEditor] = useState<EditorState | null>(null);
  const editorRef = useRef<HTMLDivElement | null>(null);

  /** Open the editor inside the card and bring it into view: it replaces the
   *  revision list, which on a long list has scrolled the button far down the
   *  page. Requested twice so the scroll waits for that first paint. */
  const openEditor = (next: EditorState): void => {
    setEditor(next);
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
        <div className={styles.pickerRow}>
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
          <div ref={editorRef} className={styles.editorSlot}>
            <StructureEditorCard
              key={employee.userId}
              editor={editor}
              setEditor={setEditor}
              employeeId={employee.userId}
              employeeName={employee.name ?? "No Name"}
              activeComponents={activeComponents}
              library={library}
            />
          </div>
        ) : (
          <>
            <div className={styles.employeeRow}>
              <h3 className={styles.employeeName}>
                {employee.name ?? "No Name"} · {employee.employeeCode}
              </h3>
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
            </div>
            {revisions.length === 0 ? (
              <EmptyState
                art="setup"
                headingLevel={3}
                title="No salary structure has been added for this employee yet."
                description="Please add the first salary structure to start calculating their salary."
              />
            ) : null}
            <ul className={styles.revisions}>
              {[...revisions].reverse().map((revision) => (
                <li key={revision.effectiveFrom} className={styles.revision}>
                  <div className={styles.revisionHead}>
                    <span>
                      Starts From{" "}
                      <strong className={styles.revisionDate}>{revision.effectiveFrom}</strong>
                    </span>
                    <button
                      type="button"
                      className={styles.editButton}
                      onClick={() => openEditor(editorFrom(revision, library, employee.userId))}
                    >
                      Edit
                    </button>
                  </div>
                  <RevisionLines revision={revision} library={library} />
                </li>
              ))}
            </ul>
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
