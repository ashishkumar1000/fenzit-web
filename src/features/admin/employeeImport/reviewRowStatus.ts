import type { RowResult } from "./employeeImportApi";
import { REVIEW_COLUMNS } from "./reviewColumns";

export type RowLevel = "error" | "warning" | "ready" | "neutral";
export type RowStatusWord = { word: string; short: string; level: RowLevel };

const COLUMN_LABEL = new Map(REVIEW_COLUMNS.map((c) => [c.issueColumn, c.label] as const));

/** Long catalogue headers get a short word in a 164px chip. */
const SHORT_LABEL: Record<string, string> = {
  "Mobile number": "Mobile",
  "Bank account number": "Bank account",
  "Employee code": "Employee code",
  "Date of joining (DD/MM/YYYY)": "Date of joining",
  "Date of birth (DD/MM/YYYY)": "Date of birth",
  "PF account number": "PF account",
};

/** "Date of joining (DD/MM/YYYY)" reads as "Date of joining" in a chip. */
export function columnLabel(column: string): string {
  const short = SHORT_LABEL[column];
  if (short !== undefined) return short;
  const known = COLUMN_LABEL.get(column);
  if (known !== undefined) return known;
  const trimmed = column.replace(/\s*\([^)]*\)\s*$/, "").trim();
  return trimmed === "" ? column : trimmed;
}

/**
 * The severity of a row, counted from its issues rather than trusting the
 * server's summary, so a row and its chips can never disagree. A missing
 * result is neutral (the check has not run yet).
 */
export function rowLevel(result: RowResult | undefined): RowLevel {
  if (result === undefined) return "neutral";
  if (result.issues.some((i) => i.level === "error")) return "error";
  if (result.issues.some((i) => i.level === "warning")) return "warning";
  if (result.status === "error") return "error";
  if (result.status === "warning") return "warning";
  return "ready";
}

/**
 * The status cell's word. `word` names the column and the severity for one
 * issue, and counts them when there are several; `short` is what fits beside
 * the icon, and the full word stays in the accessible name and the tooltip.
 * Messages are never parsed: the wire carries prose, not a reason code.
 */
export function rowStatusWord(result: RowResult | undefined): RowStatusWord {
  const level = rowLevel(result);
  if (result === undefined || result.issues.length === 0) {
    const word = level === "error" ? "Error" : level === "warning" ? "Needs checking" : "Ready";
    return { word, short: word, level };
  }
  const errors = result.issues.filter((i) => i.level === "error");
  const warnings = result.issues.filter((i) => i.level === "warning");
  if (errors.length === 1 && warnings.length === 0) {
    const label = columnLabel(errors[0].column);
    return { word: `${label} needs fixing`, short: label, level: "error" };
  }
  if (warnings.length === 1 && errors.length === 0) {
    const label = columnLabel(warnings[0].column);
    return { word: `${label} needs checking`, short: label, level: "warning" };
  }
  if (errors.length === 0) {
    const word = `${warnings.length} ${warnings.length === 1 ? "item needs" : "items need"} checking`;
    return { word, short: word, level: "warning" };
  }
  if (warnings.length === 0) {
    const word = `${errors.length} ${errors.length === 1 ? "error" : "errors"}`;
    return { word, short: word, level: "error" };
  }
  const errorsWord = `${errors.length} ${errors.length === 1 ? "error" : "errors"}`;
  const warningsWord = `${warnings.length} ${warnings.length === 1 ? "needs" : "need"} checking`;
  return {
    word: `${errorsWord}, ${warningsWord}`,
    short: errorsWord,
    level: "error",
  };
}

/** Issues that belong to one editable cell, in wire order. */
export function issuesForColumn(result: RowResult | undefined, issueColumn: string) {
  return (result?.issues ?? []).filter((i) => i.column === issueColumn);
}
