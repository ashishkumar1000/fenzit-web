import { normalizeMoney, normalizePercent } from "../../payrollFormat";
import type { FormulaNode } from "../../payrollViews";
import type { EditorLine, EditorState } from "./StructureEditor";

/**
 * Whether the editor carries work the owner has not saved. The comparison is
 * on the values the save would send — each line's mode and its amount,
 * percentage, base or adjustment, plus the start date — never on object
 * identity: opening the same revision again builds new objects, and "30000"
 * typed over "30000.00" is the same ₹30,000 on the wire.
 *
 * `opened` is the draft as it stood when the editor was opened: for Edit that
 * is the stored revision read through `editorFrom`, and for a new dated
 * revision it is the copy the owner started from, so merely opening one is not
 * a change.
 */
export function isDraftChanged(draft: EditorState, opened: EditorState): boolean {
  return fingerprint(draft) !== fingerprint(opened);
}

function fingerprint(draft: EditorState): string {
  return [draft.effectiveFrom, ...draft.lines.map(lineFingerprint)].join("\n");
}

function lineFingerprint(line: EditorLine): string {
  const head = `${line.componentId}|${line.mode}`;
  if (line.mode === "pinned") {
    // An inactive component is resubmitted exactly as it was stored.
    return `${head}|${line.original?.amount ?? ""}|${formulaKey(line.original?.formula)}`;
  }
  if (line.mode === "amount") {
    // An empty amount on a line with a stored formula re-sends that formula
    // unchanged, so an empty box there is not a change to report.
    return `${head}|${line.amount.trim() === "" ? "" : moneyKey(line.amount)}`;
  }
  // The adjustment amount only rides the wire when an adjustment is chosen.
  const adjust = line.adjust === "" ? "" : moneyKey(line.adjustValue);
  return `${head}|${percentKey(line.percent)}|${line.ofComponentId}|${line.adjust}|${adjust}`;
}

/** Text the save normalises to one figure is one figure. */
function moneyKey(raw: string): string {
  const normalized = normalizeMoney(raw);
  return normalized ?? `raw:${raw.trim()}`;
}

function percentKey(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed === "") return "";
  const normalized = normalizePercent(trimmed);
  return normalized === null ? `raw:${trimmed}` : String(normalized);
}

function formulaKey(formula: FormulaNode | undefined): string {
  return formula === undefined ? "" : JSON.stringify(formula);
}
