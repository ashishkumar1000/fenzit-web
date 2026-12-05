import { ApiError } from "../../services/api";
import { messageForError, refusalMessage } from "../../utils/errorMessages";

/**
 * The extra-payment dialogs' error copy. A 4xx body's sentence is BE
 * product copy and is shown verbatim; when there is none, this map covers
 * every code the four routes return, so the dialog never falls through to
 * the shared map's run-oriented copy (its PAYROLL_NOT_SALARY_MONTH and
 * IDEMPOTENCY_KEY_REUSED lines are about runs and the employee import).
 */

export const NETWORK_SAVE_MESSAGE = "Could not save. Check your connection and try again.";
export const KEY_REUSED_MESSAGE = "This may already be saved. Check the list before saving again.";

const EXTRAS_MESSAGES: Record<string, string> = {
  VALIDATION_ERROR: "Check the details and try again.",
  RESOURCE_NOT_FOUND: "This extra payment no longer exists. The list has been refreshed.",
  DUPLICATE_RESOURCE: "This employee already has an extra payment with this reason for the month.",
  PAYROLL_MONTH_LOCKED: "This month is locked. Extra payments cannot change.",
  PAYROLL_NOT_SALARY_MONTH: "Extra payments can only be added to the salary month.",
  PAYROLL_RUN_IN_PROGRESS: "Salary is being calculated. Try again once it finishes.",
  OFFCYCLE_LINE_CHANGED:
    "This extra payment changed while you were editing. Close and open it again.",
  RECOVERY_MORE_THAN_PAY: "The recoveries would be more than this employee's pay for the month.",
  IDEMPOTENCY_KEY_REUSED: KEY_REUSED_MESSAGE,
};

/** True for "no response came back" (a network failure or the timeout). */
export function isNoResponse(error: unknown): boolean {
  return error instanceof ApiError && error.status === 0;
}

export function extrasErrorMessage(error: unknown): string {
  if (isNoResponse(error)) return NETWORK_SAVE_MESSAGE;
  if (!(error instanceof ApiError)) return messageForError(error);
  // The key-reused body is developer copy ("This request ID…"): our own line.
  if (error.errorCode === "IDEMPOTENCY_KEY_REUSED") return KEY_REUSED_MESSAGE;
  const refusal = refusalMessage(error);
  if (refusal !== null) return refusal;
  // Throttle, size and auth refusals carry framework copy ("Too Many Requests"): ours.
  if (error.status >= 400 && error.status < 500 && ![401, 403, 413, 429].includes(error.status)) {
    const body = error.body as { message?: unknown } | null | undefined;
    if (body != null && typeof body.message === "string" && body.message !== "") {
      return body.message;
    }
  }
  const known = error.errorCode !== undefined ? EXTRAS_MESSAGES[error.errorCode] : undefined;
  return known ?? messageForError(error);
}
