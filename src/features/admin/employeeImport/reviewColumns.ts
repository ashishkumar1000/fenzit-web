import type { ImportRow } from "./employeeImportApi";

/**
 * `issueColumn` is the catalogue header the BE puts on each issue (its
 * `column` field), so an issue lands on exactly one cell.
 */
export type ReviewColumn = {
  key: keyof ImportRow;
  label: string;
  issueColumn: string;
  required?: boolean;
};

/** A sentence of help where the rule is not obvious, or null. */
export function editorHelp(key: keyof ImportRow): string | null {
  if (key === "mobile") return "10 digits, starting with 6, 7, 8 or 9.";
  if (key === "dateOfJoining") return "DD/MM/YYYY, for example 15/03/2026.";
  if (key === "skills") return "Separate skills with commas.";
  return null;
}

/** The columns the review shows. Full detail stays in the sheet. */
export const REVIEW_COLUMNS: ReviewColumn[] = [
  { key: "fullName", label: "Full name", issueColumn: "Full name", required: true },
  { key: "mobile", label: "Mobile", issueColumn: "Mobile number", required: true },
  { key: "role", label: "Role", issueColumn: "Role" },
  { key: "office", label: "Office", issueColumn: "Office" },
  { key: "reportsTo", label: "Reports to", issueColumn: "Reports to" },
  { key: "skills", label: "Skills", issueColumn: "Skills" },
  { key: "dateOfJoining", label: "Date of joining", issueColumn: "Date of joining (DD/MM/YYYY)" },
];
