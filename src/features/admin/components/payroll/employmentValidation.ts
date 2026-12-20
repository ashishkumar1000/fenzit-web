import {
  EMPLOYMENT_FIELD_RULES,
  EMPLOYMENT_FIELDS,
  type EmploymentField,
} from "../../employmentSections";
import type { EmploymentView } from "../../payrollViews";
import { isRealDay } from "../../esiForm";
import { istToday } from "../../format";

export type EmploymentErrors = Partial<Record<EmploymentField, string>>;

const FIELD_NAMES: Record<EmploymentField, string> = {
  employeeCode: "Employee code",
  joinDate: "Joining date",
  exitDate: "Leaving date",
  pan: "PAN",
  dateOfBirth: "Date of birth",
  fatherName: "Father's name",
  motherName: "Mother's name",
  spouseName: "Spouse's name",
  pfAccountNumber: "PF account number",
  uanNumber: "UAN",
  esiNumber: "ESI number",
  designation: "Designation",
  department: "Department",
  bankAccountNumber: "Bank account number",
  ifscCode: "IFSC",
  bankName: "Bank name",
};

const SHAPE_MESSAGES: Partial<Record<EmploymentField, string>> = {
  pan: "Enter PAN as 5 letters, then 4 digits, then 1 letter (like ABCDE1234F).",
  uanNumber: "UAN must be exactly 12 digits.",
  bankAccountNumber: "Bank account number must be 9 to 18 digits.",
  ifscCode: "IFSC must be 4 letters followed by 7 letters or digits (like HDFC0001234).",
};

const asText = (value: string | null): string => value ?? "";

const isLeapYear = (year: number): boolean =>
  (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;

/** The BE's age floor (employment-rules): a 29 Feb birth turns 14 on 1 Mar in
 *  a non-leap year. */
export function isOldEnough(dobIso: string, todayIso: string): boolean {
  if (dobIso > todayIso) return false;
  const year = Number(dobIso.slice(0, 4)) + 14;
  let monthDay = dobIso.slice(5);
  if (monthDay === "02-29" && !isLeapYear(year)) monthDay = "03-01";
  return todayIso >= `${year}-${monthDay}`;
}

/**
 * The employment dialog's client-side pass over the same field rules the BE
 * validates, so a bad value lands on its own field (with `aria-invalid` and a
 * section marker) instead of a generic footer message. Only changed fields
 * are checked for shape/length — untouched keys never ride the PATCH — while
 * the join/exit pair is always checked on the post-write state.
 */
export function validateEmployment(
  values: Record<EmploymentField, string>,
  original: EmploymentView,
  today: string = istToday(),
): EmploymentErrors {
  const errors: EmploymentErrors = {};
  const trimmed = {} as Record<EmploymentField, string>;
  for (const field of EMPLOYMENT_FIELDS) trimmed[field] = values[field].trim();

  for (const field of EMPLOYMENT_FIELDS) {
    const dirty = trimmed[field] !== asText(original[field]);
    if (!dirty) continue;
    // ESI has its own live check (`esiNumberError`) that keeps Save closed and
    // shows its inline message; one rule, not two copies drifting apart.
    if (field === "esiNumber") continue;
    const value = trimmed[field];
    if (field === "employeeCode") {
      if (value === "") {
        errors[field] = "The employee code cannot be cleared.";
        continue;
      }
    } else if (value === "") {
      // Emptying any other field is the BE's clear verb.
      continue;
    }
    const rule = EMPLOYMENT_FIELD_RULES[field];
    if (rule.format === "date") {
      if (!isRealDay(value)) errors[field] = `${FIELD_NAMES[field]} must be a real date.`;
      continue;
    }
    if (rule.pattern !== undefined) {
      if (!new RegExp(rule.pattern).test(value)) {
        errors[field] =
          SHAPE_MESSAGES[field] ?? `${FIELD_NAMES[field]} is not in the right format.`;
      }
      continue;
    }
    if (rule.maxLength !== undefined && value.length > rule.maxLength) {
      errors[field] = `${FIELD_NAMES[field]} must be ${rule.maxLength} characters or fewer.`;
    }
  }

  const dobDirty = trimmed.dateOfBirth !== asText(original.dateOfBirth);
  if (
    dobDirty &&
    errors.dateOfBirth === undefined &&
    trimmed.dateOfBirth !== "" &&
    !isOldEnough(trimmed.dateOfBirth, today)
  ) {
    errors.dateOfBirth = "The employee must be at least 14 years old.";
  }

  // The BE checks the post-write join/exit state whichever side of the pair
  // changed, so a later joining date cannot slip past an existing leaving date.
  const join = trimmed.joinDate;
  const exit = trimmed.exitDate;
  if (exit !== "" && errors.exitDate === undefined && errors.joinDate === undefined) {
    if (join === "") {
      errors.exitDate = "A leaving date needs a joining date. Set the joining date first.";
    } else if (isRealDay(join) && isRealDay(exit) && exit < join) {
      errors.exitDate = "The leaving date cannot be before the joining date.";
    }
  }
  return errors;
}
