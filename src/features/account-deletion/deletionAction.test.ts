import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import type { ActionFunctionArgs } from "react-router";
import {
  clearApiBase,
  installFetchMock,
  jsonResponse,
  restoreFetchMock,
  sentRequests,
  setRespond,
  useApiBase,
} from "../../testing/fetchMock";
import { deleteAccountAction, type DeletionStep } from "./deletionAction";
import { PHONE_HINT } from "./deletionInput";

/**
 * The /delete-account action is the server-side guard for the public deletion
 * flow: step one validates the Indian mobile and asks for a code, step two
 * re-checks the confirm tick and the 4-digit code before posting. A tampered
 * form must never reach the deletion endpoint.
 */

function post(fields: Record<string, string>): ActionFunctionArgs {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.set(key, value);
  const request = new Request("http://localhost/delete-account", {
    method: "POST",
    body: form,
  });
  return { request, params: {}, context: {} } as unknown as ActionFunctionArgs;
}

const START_AGAIN = "That code request has ended. Enter your number again to get a new code.";
const CODE_HINT = "Enter the 4-digit code we sent you.";
const CONFIRM_HINT =
  "Tick the box to confirm you understand. Nothing is deleted until our team approves the request.";

beforeAll(() => useApiBase());
afterAll(() => clearApiBase());
beforeEach(() => installFetchMock());
afterEach(() => restoreFetchMock());

describe("deleteAccountAction: sending the code", () => {
  it("sends the cleaned number and returns the code step with the formatted label", async () => {
    setRespond(() =>
      jsonResponse({ otp_session_id: "sess-del-1", expires_at: "2026-12-17T10:05:00Z" }),
    );

    const result = await deleteAccountAction(
      post({ intent: "send-code", phone: "+91 98765 43210" }),
    );

    expect(result).toEqual({
      step: "code",
      otpSessionId: "sess-del-1",
      phoneLabel: "+91 98765 43210",
    });
    expect(sentRequests()).toHaveLength(1);
    expect(sentRequests()[0]?.body).toEqual({
      countryCode: "+91",
      phoneNumber: "9876543210",
    });
  });

  it("treats a missing intent as step one, not as a code submit", async () => {
    setRespond(() =>
      jsonResponse({ otp_session_id: "sess-del-2", expires_at: "2026-12-17T10:05:00Z" }),
    );

    const result = await deleteAccountAction(post({ phone: "9876543210" }));

    expect(result).toMatchObject({ step: "code", otpSessionId: "sess-del-2" });
  });

  it("refuses a malformed number with the phone hint and sends nothing", async () => {
    for (const phone of ["", "5876543210", "987654321", "09876543210"]) {
      const result = await deleteAccountAction(post({ intent: "send-code", phone }));
      expect(result).toEqual({ step: "phone", error: PHONE_HINT });
    }
    expect(sentRequests()).toHaveLength(0);
  });

  it("maps a failed send to plain English on the phone step", async () => {
    setRespond((url) =>
      url.endsWith("/auth/otp/send")
        ? jsonResponse({ error_code: "RATE_LIMITED", message: "x" }, 429)
        : jsonResponse({}),
    );

    const result = await deleteAccountAction(post({ intent: "send-code", phone: "9876543210" }));

    expect(result).toEqual({
      step: "phone",
      error: "You have tried too many times. Please wait a few minutes and try again.",
    });
    expect(sentRequests()).toHaveLength(1);
  });
});

describe("deleteAccountAction: submitting the code", () => {
  const codeFields = {
    intent: "submit-code",
    otpSessionId: "sess-del-1",
    phoneLabel: "+91 98765 43210",
    confirm: "yes",
    otpCode: "1234",
  };

  it("returns to the phone step when the code session is missing", async () => {
    const result = await deleteAccountAction(post({ ...codeFields, otpSessionId: "" }));

    expect(result).toEqual({ step: "phone", error: START_AGAIN });
    expect(sentRequests()).toHaveLength(0);
  });

  it("refuses an unticked confirm box and keeps the code step details", async () => {
    for (const confirm of ["", "no", "true"]) {
      const result = await deleteAccountAction(post({ ...codeFields, confirm }));
      expect(result).toEqual({
        step: "code",
        otpSessionId: "sess-del-1",
        phoneLabel: "+91 98765 43210",
        error: CONFIRM_HINT,
      });
    }
    expect(sentRequests()).toHaveLength(0);
  });

  it("refuses a code that is not exactly four digits, before any request", async () => {
    for (const otpCode of ["", "123", "12345", "12a4", "1234 5"]) {
      const result = await deleteAccountAction(post({ ...codeFields, otpCode }));
      expect(result).toEqual({
        step: "code",
        otpSessionId: "sess-del-1",
        phoneLabel: "+91 98765 43210",
        error: CODE_HINT,
      });
    }
    expect(sentRequests()).toHaveLength(0);
  });

  it("trims the code, submits the request and lands on done", async () => {
    setRespond(() => new Response(null, { status: 204 }));

    const result: DeletionStep = await deleteAccountAction(
      post({ ...codeFields, otpCode: " 1234 " }),
    );

    expect(result).toEqual({ step: "done" });
    expect(sentRequests()).toHaveLength(1);
    const [request] = sentRequests();
    expect(request.url).toBe("https://api.test.example/api/v1/account-deletion/requests");
    expect(request.body).toEqual({ otpSessionId: "sess-del-1", otpCode: "1234" });
    expect(request.headers.get("Content-Type")).toBe("application/json");
    expect(request.headers.get("Authorization")).toBeNull();
  });

  it("keeps the code step with the mapped error when the backend refuses the code", async () => {
    setRespond(() => jsonResponse({ error_code: "INVALID_OTP", message: "bad code" }, 401));

    const result = await deleteAccountAction(post({ ...codeFields, otpCode: "9999" }));

    expect(result).toEqual({
      step: "code",
      otpSessionId: "sess-del-1",
      phoneLabel: "+91 98765 43210",
      error: "That code is not right. Check it and try again.",
    });
    expect(sentRequests()).toHaveLength(1);
  });

  it("keeps the session for a retry when the server has an unexpected failure", async () => {
    setRespond(() => jsonResponse({ error_code: "INTERNAL", message: "x" }, 500));

    const result = await deleteAccountAction(post(codeFields));

    expect(result).toEqual({
      step: "code",
      otpSessionId: "sess-del-1",
      phoneLabel: "+91 98765 43210",
      error: "Something went wrong. Please try again in a few moments.",
    });
  });
});
