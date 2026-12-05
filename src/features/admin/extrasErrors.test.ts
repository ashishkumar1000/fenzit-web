import { describe, expect, it } from "bun:test";
import { ApiError } from "../../services/api";
import { GENERIC_MESSAGE, SERVER_MESSAGE } from "../../utils/errorMessages";
import {
  extrasErrorMessage,
  isNoResponse,
  KEY_REUSED_MESSAGE,
  NETWORK_SAVE_MESSAGE,
} from "./extrasErrors";

// The extra-payment dialogs show the BE's own sentence when it sent one, our
// per-code line otherwise, and never the run-oriented shared copy.

const err = (status: number, code?: string, body?: unknown) =>
  new ApiError(status, "raw message", code, body);

describe("isNoResponse", () => {
  it("is true only for an ApiError with status 0", () => {
    expect(isNoResponse(err(0))).toBe(true);
    expect(isNoResponse(err(500))).toBe(false);
    expect(isNoResponse(new Error("x"))).toBe(false);
    expect(isNoResponse(null)).toBe(false);
    expect(isNoResponse({ status: 0 })).toBe(false);
  });
});

describe("extrasErrorMessage", () => {
  it("says the save may not have gone through when no response came back", () => {
    expect(extrasErrorMessage(err(0))).toBe(NETWORK_SAVE_MESSAGE);
    expect(extrasErrorMessage(err(0, "IDEMPOTENCY_KEY_REUSED"))).toBe(NETWORK_SAVE_MESSAGE);
  });

  it("uses the generic line for a non-ApiError", () => {
    expect(extrasErrorMessage(new Error("boom"))).toBe(GENERIC_MESSAGE);
    expect(extrasErrorMessage(undefined)).toBe(GENERIC_MESSAGE);
  });

  it("replaces the developer copy of a reused key with our own, whatever the body says", () => {
    const e = err(409, "IDEMPOTENCY_KEY_REUSED", {
      message: "This request ID was used",
    });
    expect(extrasErrorMessage(e)).toBe(KEY_REUSED_MESSAGE);
    expect(extrasErrorMessage(err(422, "IDEMPOTENCY_KEY_REUSED"))).toBe(KEY_REUSED_MESSAGE);
  });

  it("shows a 4xx body sentence verbatim", () => {
    const e = err(409, "DUPLICATE_RESOURCE", {
      message: "Asha already has this bonus.",
    });
    expect(extrasErrorMessage(e)).toBe("Asha already has this bonus.");
    expect(
      extrasErrorMessage(err(422, "VALIDATION_ERROR", { message: "Amount is too big." })),
    ).toBe("Amount is too big.");
  });

  it("falls back to the code map when the body message is empty, missing or not a string", () => {
    const locked = "This month is locked. Extra payments cannot change.";
    expect(extrasErrorMessage(err(409, "PAYROLL_MONTH_LOCKED", { message: "" }))).toBe(locked);
    expect(extrasErrorMessage(err(409, "PAYROLL_MONTH_LOCKED", {}))).toBe(locked);
    expect(extrasErrorMessage(err(409, "PAYROLL_MONTH_LOCKED", { message: 42 }))).toBe(locked);
    expect(extrasErrorMessage(err(409, "PAYROLL_MONTH_LOCKED", null))).toBe(locked);
    expect(extrasErrorMessage(err(409, "PAYROLL_MONTH_LOCKED", "text"))).toBe(locked);
    expect(extrasErrorMessage(err(409, "PAYROLL_MONTH_LOCKED"))).toBe(locked);
  });

  // Requirement changed (28-20): a 403 whose body carries the BE's own sentence
  // is an authority refusal and is shown; the old "ignore every 403 body" test
  // was wrong about the requirement. The guard's generic text is still not copy.
  it("shows the BE sentence of a 403 refusal", () => {
    const sentence = "Only the first admin above them or the owner can change this";
    expect(extrasErrorMessage(err(403, "FORBIDDEN", { message: sentence }))).toBe(sentence);
  });

  it("does not show the guard's generic 403 text, and still ignores a 5xx body", () => {
    expect(extrasErrorMessage(err(403, "FORBIDDEN", { message: "Forbidden resource" }))).toBe(
      "You are not allowed to do this.",
    );
    expect(extrasErrorMessage(err(500, "PAYROLL_MONTH_LOCKED", { message: "stack trace" }))).toBe(
      "This month is locked. Extra payments cannot change.",
    );
  });

  it.each([
    ["VALIDATION_ERROR", "Check the details and try again."],
    ["RESOURCE_NOT_FOUND", "This extra payment no longer exists. The list has been refreshed."],
    [
      "DUPLICATE_RESOURCE",
      "This employee already has an extra payment with this reason for the month.",
    ],
    ["PAYROLL_MONTH_LOCKED", "This month is locked. Extra payments cannot change."],
    ["PAYROLL_NOT_SALARY_MONTH", "Extra payments can only be added to the salary month."],
    ["PAYROLL_RUN_IN_PROGRESS", "Salary is being calculated. Try again once it finishes."],
    [
      "OFFCYCLE_LINE_CHANGED",
      "This extra payment changed while you were editing. Close and open it again.",
    ],
    [
      "RECOVERY_MORE_THAN_PAY",
      "The recoveries would be more than this employee's pay for the month.",
    ],
    ["IDEMPOTENCY_KEY_REUSED", KEY_REUSED_MESSAGE],
  ])("has our own line for %s", (code, expected) => {
    expect(extrasErrorMessage(err(409, code))).toBe(expected);
  });

  it("falls to the shared map for an unknown code, and by status for none", () => {
    expect(extrasErrorMessage(err(500, "SOMETHING_NEW"))).toBe(SERVER_MESSAGE);
    expect(extrasErrorMessage(err(409, "SOMETHING_NEW"))).toBe(GENERIC_MESSAGE);
    expect(extrasErrorMessage(err(503))).toBe(SERVER_MESSAGE);
    expect(extrasErrorMessage(err(400))).toBe(GENERIC_MESSAGE);
  });
});
