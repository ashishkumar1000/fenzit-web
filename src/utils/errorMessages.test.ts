import { describe, expect, it } from "bun:test";
import { ApiError } from "../services/api";
import {
  GENERIC_MESSAGE,
  SERVER_MESSAGE,
  messageForError,
  messageForErrorCode,
  refusalMessage,
} from "./errorMessages";

describe("messageForError: known codes", () => {
  it.each([
    ["UNAUTHORIZED", /session has expired/i],
    ["INVALID_OTP", /code is not right/i],
    ["OTP_EXPIRED", /has expired/i],
    ["RATE_LIMIT_EXCEEDED", /tried too many times/i],
    ["DUPLICATE_RESOURCE", /already exists/i],
    ["ALREADY_IN_TEAM", /already part of your team/i],
    ["NOT_AN_EMPLOYEE", /not an employee of your company/i],
    ["LEAVE_TYPE_NOT_CONFIGURABLE", /kept for history/i],
    ["LEAVE_NOT_PENDING", /no longer waiting/i],
    ["LEAVE_NOT_REVOKABLE", /not started yet/i],
    ["LEAVE_INVALID_TRANSITION", /already moved on/i],
    ["SUBSCRIPTION_EXPIRED", /plan has ended/i],
    ["APP_MODULE_DISABLED", /feature is turned off for your company/i],
    // Epic 28 — payroll's month and ownership rules.
    ["PAYROLL_OWNER_ONLY", /Only the company owner can approve or lock salary/i],
    ["PAYROLL_DIVISOR_CHANGED", /wage divisor changed/i],
    ["PAYROLL_NOT_SALARY_MONTH", /cannot be run until the salary month is locked/i],
    ["PAYROLL_MONTH_NOT_ENDED", /only be run after it has ended/i],
    ["PAYROLL_RUN_NOT_APPROVED", /owner needs to approve this month's run/i],
    ["PAYROLL_RUN_STALE", /calculated again.*approve the newest run/i],
    ["OWNER_PROTECTED", /owner can't be removed or changed/i],
    // Reports / attendance report.
    ["REPORT_RANGE_TOO_LARGE", /up to 92 days/i],
    ["REPORT_TOO_LARGE", /report is too large/i],
    ["REPORT_TOO_MANY_TECHNICIANS", /too many employees/i],
    ["REPORT_IN_FLIGHT_LIMIT", /already being prepared/i],
    ["REPORT_GENERATION_FAILED", /could not create the report/i],
    ["REPORT_PRESIGN_FAILED", /report file is not available/i],
    ["REPORT_NOT_RETRYABLE", /can no longer be retried/i],
    ["ATTENDANCE_NOT_ENABLED", /Attendance is not enabled/i],
    ["ATTENDANCE_INVALID_RANGE", /date range is not allowed/i],
  ])("maps %s to its own copy", (code, expected) => {
    expect(messageForError(new ApiError(400, "technical", code))).toMatch(expected);
  });
});

describe("messageForError: no leaked developer text", () => {
  it("never shows the technical 'Request failed with status' text for a 4xx", () => {
    const message = messageForError(new ApiError(422, "Request failed with status 422"));

    expect(message).toBe(GENERIC_MESSAGE);
    expect(message).not.toMatch(/status \d+/i);
  });

  it("gives an unknown code the generic message", () => {
    expect(messageForError(new ApiError(409, "x", "SOMETHING_NEW"))).toBe(GENERIC_MESSAGE);
  });

  it("gives a 5xx with no known code the server message", () => {
    expect(messageForError(new ApiError(503, "x"))).toBe(SERVER_MESSAGE);
  });

  it("uses the known code over the status when both are present", () => {
    expect(messageForError(new ApiError(500, "x", "INVALID_OTP"))).toMatch(/code is not right/i);
  });
});

describe("messageForErrorCode: raw status codes", () => {
  it("returns mapped copy for a known code and null otherwise", () => {
    expect(messageForErrorCode("REPORT_PRESIGN_FAILED")).toMatch(/report file is not available/i);
    expect(messageForErrorCode("SOMETHING_NEW")).toBeNull();
    expect(messageForErrorCode(null)).toBeNull();
    expect(messageForErrorCode(undefined)).toBeNull();
  });
});

describe("messageForError: no response", () => {
  it("shows the network message for status 0, which is already plain English", () => {
    expect(
      messageForError(
        new ApiError(
          0,
          "Could not connect to the server. Please check your internet connection and try again.",
        ),
      ),
    ).toMatch(/check your internet connection/i);
  });
});

describe("messageForError: anything that is not an ApiError", () => {
  it("gives the generic message for a plain Error, without its text", () => {
    expect(messageForError(new Error("TypeError: x is undefined"))).toBe(GENERIC_MESSAGE);
  });

  it("gives the generic message for a thrown string", () => {
    expect(messageForError("boom")).toBe(GENERIC_MESSAGE);
  });
});

describe("messageForError: payroll extras refusals", () => {
  it.each(["PAYROLL_EXTRAS_NOT_IN_RUN", "PAYROLL_RUN_IN_PROGRESS", "PAYROLL_MONTH_LOCKED"])(
    "%s gives a specific sentence, not the generic or server line, whatever the status",
    (code) => {
      for (const status of [400, 409, 422]) {
        const message = messageForError(new ApiError(status, "developer text", code));
        expect(message).not.toBe(GENERIC_MESSAGE);
        expect(message).not.toBe(SERVER_MESSAGE);
        expect(message).not.toContain("developer text");
        expect(message.endsWith(".")).toBe(true);
      }
    },
  );

  it("PAYROLL_EXTRAS_NOT_IN_RUN says what to do about the added payments", () => {
    const message = messageForError(new ApiError(409, "x", "PAYROLL_EXTRAS_NOT_IN_RUN"));
    expect(message).toMatch(/extra payments/i);
    expect(message).toMatch(/run the month again|cancel them/i);
  });

  it("PAYROLL_EXTRAS_NOT_IN_RUN points the owner to the Extra Payments tab", () => {
    expect(messageForError(new ApiError(409, "x", "PAYROLL_EXTRAS_NOT_IN_RUN"))).toMatch(
      /Extra Payments tab/,
    );
  });

  it("PAYROLL_RUN_IN_PROGRESS tells the owner to wait", () => {
    expect(messageForError(new ApiError(409, "x", "PAYROLL_RUN_IN_PROGRESS"))).toMatch(
      /being calculated.*try again/i,
    );
  });

  it("PAYROLL_MONTH_LOCKED says the month is locked", () => {
    expect(messageForError(new ApiError(409, "x", "PAYROLL_MONTH_LOCKED"))).toMatch(/locked/i);
  });
});

describe("refusalMessage: a 403 that carries the BE's own sentence", () => {
  const SENTENCE = "Only the first admin above them or the owner can change this";
  const e = (status: number, body: unknown) => new ApiError(status, "technical", "FORBIDDEN", body);

  it("returns the sentence of a 403", () => {
    expect(refusalMessage(e(403, { message: SENTENCE }))).toBe(SENTENCE);
  });

  it.each([
    ["the guard's generic text", { message: "Forbidden resource" }],
    ["the guard's missing permission", { message: "Insufficient permissions" }],
    ["the guard's missing company", { message: "Name the company with the X-Company-Id header" }],
    ["an empty message", { message: "" }],
    ["a non-string message", { message: ["a", "b"] }],
    ["no message", {}],
    ["a null body", null],
    ["no body", undefined],
    ["a string body", "Forbidden"],
  ])("is null for %s (a dead session, not copy)", (_why, body) => {
    expect(refusalMessage(e(403, body))).toBeNull();
  });

  it("a mapped error_code gives the FE copy, never the body", () => {
    const mapped = new ApiError(403, "x", "OWNER_PROTECTED", { message: SENTENCE });
    expect(refusalMessage(mapped)).toBe(messageForError(mapped));
  });

  it("returns the sentence of an unmapped code", () => {
    const own = new ApiError(403, "x", "ATTENDANCE_NOT_TRACKED", { message: SENTENCE });
    expect(refusalMessage(own)).toBe(SENTENCE);
  });

  it.each([401, 400, 404, 409, 500, 503])(
    "is null for status %i even with a sentence",
    (status) => {
      expect(refusalMessage(e(status, { message: SENTENCE }))).toBeNull();
    },
  );

  it("is null for anything that is not an ApiError", () => {
    expect(refusalMessage(new Error(SENTENCE))).toBeNull();
    expect(refusalMessage({ status: 403, body: { message: SENTENCE } })).toBeNull();
    expect(refusalMessage(null)).toBeNull();
  });
});
