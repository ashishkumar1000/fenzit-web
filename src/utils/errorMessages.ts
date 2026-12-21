import { ApiError, NoCompanySelectedError } from "../services/api";

// Plain-English copy for each error_code the BE can return. Screens show these
// strings, never ApiError.message, because that text is written for developers.
const MESSAGES_BY_CODE = new Map<string, string>([
  ["UNAUTHORIZED", "Your session has expired. Please sign in again."],
  ["FORBIDDEN", "You are not allowed to do this."],
  ["VALIDATION_ERROR", "Please correct the highlighted details and try again."],
  ["RESOURCE_NOT_FOUND", "We could not find this information. It may have been removed."],
  ["NOT_AN_EMPLOYEE", "This person is not an employee of your company."],
  // Neutral on purpose: a duplicate on one screen must not say that another
  // company holds the number. Screen-specific wording belongs at the call site.
  ["DUPLICATE_RESOURCE", "This information already exists."],
  ["ALREADY_IN_TEAM", "This employee is already part of your team."],
  [
    "RATE_LIMIT_EXCEEDED",
    "You have tried too many times. Please wait a few minutes and try again.",
  ],
  ["RATE_LIMITED", "You have tried too many times. Please wait a few minutes and try again."],
  // The owner's writes in a lapsed company get a 402, not a 403. Saying so is
  // the difference between "ask support to renew" and a retry that cannot work.
  // Screen-neutral: this one map serves every owner write, not just the import.
  [
    "SUBSCRIPTION_EXPIRED",
    "Your company's plan has ended. Please contact Fenzit support to renew it before making changes.",
  ],
  ["INVALID_OTP", "That code is not right. Check it and try again."],
  ["OTP_EXPIRED", "That code has expired. Ask for a new one."],
  ["OTP_SESSION_LOCKED", "Too many wrong codes. Wait before you try again."],
  ["OTP_SEND_FAILED", "We could not send the code. Try again in a moment."],
  ["REPORT_ALREADY_RESOLVED", "Someone already handled this report. The list has been refreshed."],
  [
    "DELETION_REQUEST_ALREADY_RESOLVED",
    "Someone already handled this request. The list has been refreshed.",
  ],
  ["JOB_NOT_PENDING", "That job was already decided. The list has been refreshed."],
  ["JOB_NOT_MODIFIABLE", "That job can no longer be edited. The list has been refreshed."],
  ["LEAVE_TYPE_NOT_CONFIGURABLE", "That leave type is kept for history and cannot be edited."],
  [
    "LEAVE_NOT_PENDING",
    "That request is no longer waiting for a decision. The list has been refreshed.",
  ],
  ["LEAVE_NOT_REVOKABLE", "Only leave that has not started yet can be revoked."],
  ["LEAVE_INVALID_TRANSITION", "That request has already moved on. The list has been refreshed."],
  // Epic 24 — the reporting tree's refusals (CAP-1/CAP-6). The BE speaks these
  // as plain English already, but the console maps the code so the invite and
  // the profile dialog say the same thing (standards §6: never the raw text).
  ["MEMBER_IS_ADMIN", "An owner sits at the top of the team and cannot report to anyone."],
  [
    "MANAGER_NOT_ACTIVE",
    "That person is not an active member of the company, so they cannot be a reporting manager.",
  ],
  [
    "HIERARCHY_CYCLE",
    "That person already reports to this person, directly or through someone else.",
  ],
  [
    "HIERARCHY_DEPTH",
    "That would make the team more than 20 levels deep. Pick a manager higher up.",
  ],
  // Employee app visibility (SPEC-employee-app-visibility). The owner turned
  // the component off, so the server refuses the write rather than the client
  // hiding a control that used to work.
  [
    "APP_MODULE_DISABLED",
    "This feature is turned off for your company. Ask the company owner to turn it on.",
  ],
  // Profile (SPEC-web-profile-and-org-logo). One email belongs to one person;
  // an image is checked again on the server after the upload.
  ["EMAIL_TAKEN", "That email is already used by another account. Try a different one."],
  ["IMAGE_INVALID", "Choose a PNG or JPG image up to 2 MB."],
  ["IMAGE_UPLOAD_STALE", "Someone else changed the logo. Try again."],
  // Employee bulk import (plan 8). The 409 does not name the running batch, so the copy points to waiting.
  [
    "IMPORT_ALREADY_RUNNING",
    "Another employee import is already running. Please wait until it finishes.",
  ],
  // The key was sent with different rows. The import screen starts a new attempt.
  [
    "IDEMPOTENCY_KEY_REUSED",
    "Some employee details have changed. Please check them and confirm again.",
  ],
  // Epic 28 — payroll's month and ownership rules. The payroll action shows
  // the BE's own 4xx sentence verbatim where it has one; these are the
  // fallbacks for everywhere else. The 403 OWNER_ONLY is not a dead session
  // (payrollAction's boundary keeps the person signed in).
  ["PAYROLL_OWNER_ONLY", "Only the company owner can approve or lock salary."],
  // 28-19: the owner approves a run before the month can be locked.
  [
    "PAYROLL_RUN_NOT_APPROVED",
    "The company owner needs to approve this month's run before it can be locked.",
  ],
  [
    "PAYROLL_RUN_STALE",
    "This month was calculated again. Reload the page and approve the newest run.",
  ],
  [
    "PAYROLL_DIVISOR_CHANGED",
    "The wage divisor changed since this month was run. Run it again before locking.",
  ],
  ["PAYROLL_NOT_SALARY_MONTH", "This month cannot be run until the salary month is locked."],
  ["PAYROLL_MONTH_NOT_ENDED", "This month can only be run after it has ended."],
  // 28-15: the lock is refused while extra payments added after the last run
  // are still staged. The Extra Payments tab lists them.
  [
    "PAYROLL_EXTRAS_NOT_IN_RUN",
    "Some extra payments were added after this month was calculated. Run the month again, or cancel them on the Extra Payments tab, then lock.",
  ],
  ["PAYROLL_RUN_IN_PROGRESS", "Salary is being calculated. Try again once it finishes."],
  ["PAYROLL_MONTH_LOCKED", "This month is locked and cannot change."],
  // Reports and attendance-report refusals/failures (Epic 12/21).
  ["REPORT_RANGE_TOO_LARGE", "A report can cover up to 92 days at a time. Choose a shorter range."],
  ["REPORT_TOO_LARGE", "That report is too large. Choose a shorter date range or fewer employees."],
  ["REPORT_TOO_MANY_TECHNICIANS", "You selected too many employees for one report."],
  [
    "REPORT_IN_FLIGHT_LIMIT",
    "Too many reports are already being prepared. Wait for one to finish, then try again.",
  ],
  ["REPORT_GENERATION_FAILED", "We could not create the report. Please try again."],
  [
    "REPORT_PRESIGN_FAILED",
    "The report file is not available right now. Please try again in a moment.",
  ],
  [
    "REPORT_NOT_RETRYABLE",
    "This report can no longer be retried. Refresh the history and try again.",
  ],
  [
    "ATTENDANCE_NOT_ENABLED",
    "Attendance is not enabled for your company. Set up attendance before downloading the report.",
  ],
  [
    "ATTENDANCE_INVALID_RANGE",
    "The selected date range is not allowed. Check the dates and try again.",
  ],
  [
    "OWNER_PROTECTED",
    "The owner can't be removed or changed. Contact Fenzit support to change the owner.",
  ],
]);

export const NO_COMPANY_MESSAGE =
  "Please select a company first. Search for the person and select the company you want to manage.";
export const GENERIC_MESSAGE = "Something went wrong. Please try again.";
export const SERVER_MESSAGE = "Something went wrong. Please try again in a few moments.";

/**
 * Turns any thrown value into a sentence a user can read. Known `error_code`s
 * get their own copy. Server failures get a retry prompt. Anything else gets
 * the generic message.
 */
// The permissions guard's 403 texts (FORBIDDEN too): access lost, a dead session.
// The BE gives authority refusals the same code, so these are deny-listed by text.
const GUARD_MESSAGES = new Set([
  "Forbidden resource",
  "Insufficient permissions",
  "Name the company with the X-Company-Id header",
]);

/** A 403 whose body carries the BE's own plain sentence (an authority refusal
 *  such as "Only the first admin above them or the owner can change this").
 *  Not a dead session. The guard's own texts are not copy, and a 403 whose
 *  error_code has FE copy shows that copy, never the body. */
export function refusalMessage(error: unknown): string | null {
  if (!(error instanceof ApiError) || error.status !== 403) return null;
  if (error.errorCode !== undefined && error.errorCode !== "FORBIDDEN") {
    const copy = MESSAGES_BY_CODE.get(error.errorCode);
    if (copy !== undefined) return copy;
  }
  const body = error.body as { message?: unknown } | null | undefined;
  const text = body?.message;
  return typeof text === "string" && text !== "" && !GUARD_MESSAGES.has(text) ? text : null;
}

/** Plain-English copy for a known BE error code, or null when unmapped. */
export function messageForErrorCode(code: string | null | undefined): string | null {
  if (code === null || code === undefined) return null;
  return MESSAGES_BY_CODE.get(code) ?? null;
}

export function messageForError(error: unknown): string {
  if (error instanceof NoCompanySelectedError) {
    return NO_COMPANY_MESSAGE;
  }
  if (!(error instanceof ApiError)) {
    return GENERIC_MESSAGE;
  }

  // Status 0 means no response came back. Its message is already plain English.
  if (error.status === 0) {
    return error.message;
  }

  if (error.errorCode !== undefined) {
    const known = MESSAGES_BY_CODE.get(error.errorCode);
    if (known !== undefined) {
      return known;
    }
  }

  return error.status >= 500 ? SERVER_MESSAGE : GENERIC_MESSAGE;
}
