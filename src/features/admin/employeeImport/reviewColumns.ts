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
  if (key === "mobile") return "Enter a 10-digit number starting with 6, 7, 8 or 9.";
  if (key === "dateOfJoining") return "Enter the date as DD/MM/YYYY. Example: 15/03/2026.";
  if (key === "dateOfBirth")
    return "Enter the date as DD/MM/YYYY. Employee must be at least 14 years old.";
  if (key === "skills") return "Enter skills separated by commas.";
  if (key === "pan") return "Enter 5 letters, followed by 4 numbers and 1 letter.";
  if (key === "uan") return "Enter exactly 12 numbers.";
  if (key === "esiNumber") return "Enter exactly 10 numbers.";
  if (key === "bankAccount") return "Enter 9 to 18 numbers.";
  if (key === "ifsc") return "Enter the bank's IFSC code. Example: ABCD0XXXXXX.";
  return null;
}

/**
 * Every column of the sheet, in the template's order. A row issue must always
 * have a cell to fix, so this list follows the catalogue rather than a
 * curated subset. The table scrolls sideways; the name and status stay pinned.
 */
export const REVIEW_COLUMNS: ReviewColumn[] = [
  { key: "fullName", label: "Full name", issueColumn: "Full name", required: true },
  { key: "mobile", label: "Mobile number", issueColumn: "Mobile number", required: true },
  { key: "role", label: "Access type", issueColumn: "Access type" },
  { key: "reportsTo", label: "Manager", issueColumn: "Manager" },
  { key: "skills", label: "Work skills", issueColumn: "Work skills" },
  { key: "employeeCode", label: "Employee ID", issueColumn: "Employee ID" },
  { key: "designation", label: "Job title", issueColumn: "Job title" },
  { key: "department", label: "Department", issueColumn: "Department" },
  { key: "dateOfJoining", label: "Joining date", issueColumn: "Joining date (DD/MM/YYYY)" },
  { key: "office", label: "Office", issueColumn: "Office" },
  { key: "dateOfBirth", label: "Date of birth", issueColumn: "Date of birth (DD/MM/YYYY)" },
  { key: "fathersName", label: "Father's name", issueColumn: "Father's name" },
  { key: "mothersName", label: "Mother's name", issueColumn: "Mother's name" },
  { key: "spousesName", label: "Spouse's name", issueColumn: "Spouse's name" },
  { key: "pan", label: "PAN number", issueColumn: "PAN number" },
  { key: "uan", label: "UAN number", issueColumn: "UAN number" },
  { key: "esiNumber", label: "ESI number", issueColumn: "ESI number" },
  { key: "pfAccount", label: "PF account number", issueColumn: "PF account number" },
  { key: "bankAccount", label: "Bank account number", issueColumn: "Bank account number" },
  { key: "ifsc", label: "IFSC code", issueColumn: "IFSC code" },
  { key: "bankName", label: "Bank name", issueColumn: "Bank name" },
];
