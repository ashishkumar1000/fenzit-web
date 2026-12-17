import { describe, expect, it } from "bun:test";
import { REVIEW_COLUMNS, editorHelp } from "./reviewColumns";

const EXPECTED_ISSUE_COLUMNS = [
  "Full name",
  "Mobile number",
  "Access type",
  "Manager",
  "Work skills",
  "Employee ID",
  "Job title",
  "Department",
  "Joining date (DD/MM/YYYY)",
  "Office",
  "Date of birth (DD/MM/YYYY)",
  "Father's name",
  "Mother's name",
  "Spouse's name",
  "PAN number",
  "UAN number",
  "ESI number",
  "PF account number",
  "Bank account number",
  "IFSC code",
  "Bank name",
];

const EXPECTED_LABELS = [
  "Full name",
  "Mobile number",
  "Access type",
  "Manager",
  "Work skills",
  "Employee ID",
  "Job title",
  "Department",
  "Joining date",
  "Office",
  "Date of birth",
  "Father's name",
  "Mother's name",
  "Spouse's name",
  "PAN number",
  "UAN number",
  "ESI number",
  "PF account number",
  "Bank account number",
  "IFSC code",
  "Bank name",
];

const HELP_KEYS = [
  "mobile",
  "dateOfJoining",
  "dateOfBirth",
  "skills",
  "pan",
  "uan",
  "esiNumber",
  "bankAccount",
  "ifsc",
] as const;

describe("REVIEW_COLUMNS: the import review table catalogue", () => {
  it("lists all 21 sheet columns in template order", () => {
    expect(REVIEW_COLUMNS).toHaveLength(21);
    expect(REVIEW_COLUMNS.map((column) => column.issueColumn)).toEqual(EXPECTED_ISSUE_COLUMNS);
    expect(REVIEW_COLUMNS.map((column) => column.label)).toEqual(EXPECTED_LABELS);
  });

  it("has unique column keys", () => {
    const keys = REVIEW_COLUMNS.map((column) => column.key);
    expect(new Set(keys).size).toBe(REVIEW_COLUMNS.length);
  });

  it("marks exactly Full name and Mobile number as required", () => {
    expect(
      REVIEW_COLUMNS.filter((column) => column.required === true).map((column) => column.key),
    ).toEqual(["fullName", "mobile"]);
  });

  it("offers editor help only for the columns with a formatting rule", () => {
    for (const key of HELP_KEYS) {
      const help = editorHelp(key);
      expect(typeof help).toBe("string");
      expect((help ?? "").length).toBeGreaterThan(0);
    }
    expect(editorHelp("mobile")).toContain("10-digit");
    expect(editorHelp("ifsc")).toContain("IFSC");

    const noHelpKeys = REVIEW_COLUMNS.map((column) => column.key).filter(
      (key) => !(HELP_KEYS as readonly string[]).includes(key),
    );
    expect(noHelpKeys).toHaveLength(12);
    for (const key of noHelpKeys) {
      expect(editorHelp(key)).toBeNull();
    }
  });
});
