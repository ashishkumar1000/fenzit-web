import { describe, expect, it } from "bun:test";
import { EMPLOYMENT_FIELDS, type EmploymentField } from "../../employmentSections";
import type { EmploymentView } from "../../payrollViews";
import { isOldEnough, validateEmployment } from "./employmentValidation";

const TODAY = "2026-12-20";

function original(overrides: Partial<EmploymentView> = {}): EmploymentView {
  return {
    userId: "u-a",
    employeeCode: "EMP-1",
    joinDate: "2026-09-01",
    exitDate: null,
    pan: null,
    dateOfBirth: null,
    fatherName: null,
    motherName: null,
    spouseName: null,
    pfAccountNumber: null,
    uanNumber: null,
    esiNumber: null,
    designation: null,
    department: null,
    bankAccountNumber: null,
    ifscCode: null,
    bankName: null,
    ...overrides,
  };
}

function valuesOf(source: EmploymentView): Record<EmploymentField, string> {
  const values = {} as Record<EmploymentField, string>;
  for (const field of EMPLOYMENT_FIELDS) values[field] = source[field] ?? "";
  return values;
}

function check(
  changes: Partial<Record<EmploymentField, string>>,
  base: Partial<EmploymentView> = {},
) {
  const start = original(base);
  const values = { ...valuesOf(start), ...changes };
  return validateEmployment(values, start, TODAY);
}

describe("employmentValidation: field rules", () => {
  it("accepts an unchanged record and every valid shape", () => {
    expect(check({})).toEqual({});
    expect(
      check({
        pan: "ABCDE1234F",
        uanNumber: "101234567890",
        esiNumber: "1234567890",
        bankAccountNumber: "123456789",
        ifscCode: "HDFC0001234",
        dateOfBirth: "1990-01-01",
        fatherName: "Ramesh Sharma",
      }),
    ).toEqual({});
  });

  it("refuses clearing the employee code, but allows changing it", () => {
    expect(check({ employeeCode: "" }).employeeCode).toBe("The employee code cannot be cleared.");
    expect(check({ employeeCode: "EMP-2" }).employeeCode).toBeUndefined();
  });

  it("checks PAN, UAN, bank account and IFSC shapes only when present", () => {
    expect(check({ pan: "ABCDE1234" }).pan).toContain("Enter PAN as 5 letters");
    expect(check({ pan: "ABCDE1234F" }).pan).toBeUndefined();
    expect(check({ uanNumber: "10123456789" }).uanNumber).toBe("UAN must be exactly 12 digits.");
    expect(check({ uanNumber: "101234567890" }).uanNumber).toBeUndefined();
    expect(check({ bankAccountNumber: "12345678" }).bankAccountNumber).toBe(
      "Bank account number must be 9 to 18 digits.",
    );
    expect(check({ bankAccountNumber: "123456789012345678" }).bankAccountNumber).toBeUndefined();
    expect(check({ ifscCode: "HDFC000123" }).ifscCode).toBe(
      "IFSC must be 4 letters followed by 7 letters or digits (like HDFC0001234).",
    );
    expect(check({ ifscCode: "HDFC0001234" }).ifscCode).toBeUndefined();
  });

  it("leaves ESI to its own live check so the rule is not duplicated", () => {
    expect(check({ esiNumber: "123456789" }).esiNumber).toBeUndefined();
    expect(check({ esiNumber: "1234567890" }).esiNumber).toBeUndefined();
  });

  it("checks real calendar dates and the max lengths of free text", () => {
    expect(check({ dateOfBirth: "2026-02-30" }).dateOfBirth).toBe(
      "Date of birth must be a real date.",
    );
    expect(check({ dateOfBirth: "1990-02-28" }).dateOfBirth).toBeUndefined();
    expect(check({ fatherName: "a".repeat(101) }).fatherName).toBe(
      "Father's name must be 100 characters or fewer.",
    );
    expect(check({ fatherName: "a".repeat(100) }).fatherName).toBeUndefined();
  });

  it("enforces the 14-year floor, including the leap-year boundary", () => {
    expect(check({ dateOfBirth: "2012-12-21" }).dateOfBirth).toBe(
      "The employee must be at least 14 years old.",
    );
    expect(check({ dateOfBirth: "2012-12-20" }).dateOfBirth).toBeUndefined();
    expect(isOldEnough("2012-02-29", "2026-02-28")).toBe(false);
    expect(isOldEnough("2012-02-29", "2026-03-01")).toBe(true);
    expect(isOldEnough("2027-01-01", TODAY)).toBe(false);
  });

  it("checks exit against join on the post-write state", () => {
    expect(check({ joinDate: "", exitDate: "2026-10-01" }).exitDate).toBe(
      "A leaving date needs a joining date. Set the joining date first.",
    );
    expect(check({ exitDate: "2026-08-31" }).exitDate).toBe(
      "The leaving date cannot be before the joining date.",
    );
    expect(check({ joinDate: "2026-10-16" }, { exitDate: "2026-10-15" }).exitDate).toBe(
      "The leaving date cannot be before the joining date.",
    );
    expect(check({ exitDate: "2026-09-01" }).exitDate).toBeUndefined();
    expect(check({ exitDate: "" }).exitDate).toBeUndefined();
  });

  it("trims before checking, so a padded valid value saves and a padded clear clears", () => {
    expect(check({ pan: "  ABCDE1234F  " }).pan).toBeUndefined();
    expect(check({ pan: "   " }).pan).toBeUndefined();
  });
});
