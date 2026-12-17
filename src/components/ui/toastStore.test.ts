import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { ApiError } from "../../services/api";
import {
  SESSION_ENDED_MESSAGE,
  getToastsSnapshot,
  resetToastsForTests,
  toastForFailure,
  toastIfSessionEnded,
} from "./toastStore";

// The failure-to-toast seam: a dead session (401) gets the one shared re-login
// sentence, everything else gets the mapped error_code copy. The "if session
// ended" variant stays silent on other failures because the caller's inline
// line already speaks for them.

beforeEach(resetToastsForTests);
afterEach(resetToastsForTests);

describe("toastForFailure", () => {
  it("turns a 401 into the shared session-ended alert", () => {
    toastForFailure(new ApiError(401, "Token expired", "UNAUTHORIZED"));
    const toasts = getToastsSnapshot();
    expect(toasts).toHaveLength(1);
    expect(toasts[0]).toMatchObject({ tone: "error", message: SESSION_ENDED_MESSAGE });
    expect(typeof toasts[0]?.id).toBe("number");
  });

  it("maps other failures by error_code, never by the developer message", () => {
    toastForFailure(new ApiError(429, "Too many requests", "RATE_LIMITED"));
    toastForFailure(new ApiError(500, "Queue exploded", "INTERNAL_ERROR"));
    const toasts = getToastsSnapshot();
    expect(toasts).toHaveLength(2);
    expect(toasts[0]?.message).toBe(
      "You have tried too many times. Please wait a few minutes and try again.",
    );
    expect(toasts[1]?.message).toBe("Something went wrong. Please try again in a few moments.");
    expect(toasts.every((toast) => toast.tone === "error")).toBe(true);
  });

  it("falls back to plain copy for a non-API failure", () => {
    toastForFailure(new Error("socket closed"));
    expect(getToastsSnapshot()).toHaveLength(1);
    expect(getToastsSnapshot()[0]).toMatchObject({
      tone: "error",
      message: "Something went wrong. Please try again.",
    });
  });
});

describe("toastIfSessionEnded", () => {
  it("announces a 401 as the session-ended alert", () => {
    toastIfSessionEnded(new ApiError(401, "Unauthorized"));
    expect(getToastsSnapshot()).toHaveLength(1);
    expect(getToastsSnapshot()[0]).toMatchObject({
      tone: "error",
      message: SESSION_ENDED_MESSAGE,
    });
  });

  it("stays silent for every other failure and non-API error", () => {
    toastIfSessionEnded(new ApiError(403, "Forbidden", "FORBIDDEN"));
    toastIfSessionEnded(new ApiError(500, "Server broke", "INTERNAL_ERROR"));
    toastIfSessionEnded(new Error("offline"));
    expect(getToastsSnapshot()).toEqual([]);
  });
});
