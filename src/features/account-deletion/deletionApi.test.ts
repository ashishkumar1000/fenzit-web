import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { ApiError } from "../../services/api";
import {
  clearApiBase,
  installFetchMock,
  jsonResponse,
  restoreFetchMock,
  sentRequests,
  setRespond,
  useApiBase,
} from "../../testing/fetchMock";
import { sendDeletionCode, submitDeletionRequest } from "./deletionApi";

/**
 * The public account-deletion calls. Nothing here is signed in, so neither
 * request may carry an Authorization header, and the request bodies must match
 * the backend's DTO field names exactly.
 */

beforeAll(() => useApiBase());
afterAll(() => clearApiBase());
beforeEach(() => installFetchMock());
afterEach(() => restoreFetchMock());

describe("sendDeletionCode", () => {
  it("posts the +91 phone number as JSON with no auth header", async () => {
    setRespond(() =>
      jsonResponse({
        otp_session_id: "sess-del-1",
        expires_at: "2026-12-17T10:05:00Z",
      }),
    );

    const result = await sendDeletionCode("9876543210");

    expect(result).toEqual({
      otp_session_id: "sess-del-1",
      expires_at: "2026-12-17T10:05:00Z",
    });
    expect(sentRequests()).toHaveLength(1);
    const [request] = sentRequests();
    expect(request.method).toBe("POST");
    expect(request.url).toBe("https://api.test.example/api/v1/auth/otp/send");
    expect(request.headers.get("Content-Type")).toBe("application/json");
    expect(request.headers.get("Authorization")).toBeNull();
    expect(request.body).toEqual({ countryCode: "+91", phoneNumber: "9876543210" });
  });

  it("surfaces the backend error_code for a rate-limited send", async () => {
    setRespond(() => jsonResponse({ error_code: "RATE_LIMIT_EXCEEDED", message: "too many" }, 429));

    let caught: unknown = null;
    try {
      await sendDeletionCode("9876543210");
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(ApiError);
    expect((caught as ApiError).status).toBe(429);
    expect((caught as ApiError).errorCode).toBe("RATE_LIMIT_EXCEEDED");
  });
});

describe("submitDeletionRequest", () => {
  it("posts the session and 4-digit code and accepts a 204 with no body", async () => {
    setRespond(() => new Response(null, { status: 204 }));

    const result = await submitDeletionRequest("sess-del-1", "1234");

    expect(result).toBeUndefined();
    expect(sentRequests()).toHaveLength(1);
    const [request] = sentRequests();
    expect(request.method).toBe("POST");
    expect(request.url).toBe("https://api.test.example/api/v1/account-deletion/requests");
    expect(request.headers.get("Content-Type")).toBe("application/json");
    expect(request.headers.get("Authorization")).toBeNull();
    expect(request.body).toEqual({ otpSessionId: "sess-del-1", otpCode: "1234" });
  });

  it("surfaces the error_code and rejects an empty 200 for the 204-only call", async () => {
    setRespond(() => jsonResponse({ error_code: "INVALID_OTP", message: "bad" }, 401));
    let invalid: unknown = null;
    try {
      await submitDeletionRequest("sess-del-1", "9999");
    } catch (error) {
      invalid = error;
    }
    expect(invalid).toBeInstanceOf(ApiError);
    expect((invalid as ApiError).status).toBe(401);
    expect((invalid as ApiError).errorCode).toBe("INVALID_OTP");

    restoreFetchMock();
    installFetchMock();
    setRespond(() => new Response("", { status: 200 }));
    let empty: unknown = null;
    try {
      await submitDeletionRequest("sess-del-1", "1234");
    } catch (error) {
      empty = error;
    }
    expect(empty).toBeInstanceOf(ApiError);
    expect((empty as ApiError).status).toBe(200);
  });
});
