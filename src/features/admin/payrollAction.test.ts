import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import type { ActionFunctionArgs } from "react-router";
import { adminPayrollAction, beActionError } from "./payrollAction";
import { ApiError } from "../../services/api";
import { readSession, writeSession } from "../../services/session";
import {
  clearApiBase,
  installFetchMock,
  jsonResponse,
  restoreFetchMock,
  sentRequests,
  setRespond,
  useApiBase,
} from "../../testing/fetchMock";
import { lastSent } from "../../testing/payrollPageKit";

// The payroll action's 403 boundary (28-5 D9): a refusal that names who can
// lock is product copy and must reach the person with the session intact; any
// other 403 is a dead session, exactly as everywhere else in the console.

const OWNER = {
  id: "u-owner",
  role: "company_admin",
  name: "Ravi Kumar",
  platformAdmin: false,
  email: null,
  countryCode: "+91",
  phoneNumber: "9900000001",
  employeeCode: null,
  status: "active",
  isOwner: true,
};

const SETTINGS = { divisorConvention: "fixed-26", firstSalaryMonth: "2026-10", updatedAt: null };

function ownerResponder(url: string): Response {
  if (new URL(url).pathname.endsWith("/users/me")) return jsonResponse(OWNER);
  return jsonResponse(SETTINGS);
}

function post(fields: Record<string, string>): Request {
  return new Request("https://api.test.example/admin/company/payroll", {
    method: "POST",
    body: new URLSearchParams(fields),
  });
}

function args(fields: Record<string, string>): ActionFunctionArgs {
  return { request: post(fields), params: {}, context: {} } as unknown as ActionFunctionArgs;
}

beforeAll(() => useApiBase());
afterAll(() => clearApiBase());

beforeEach(() => {
  installFetchMock();
  writeSession({ token: "tok-1", name: "Ravi" });
  setRespond(ownerResponder);
});

afterEach(() => {
  restoreFetchMock();
  window.localStorage.clear();
});

describe("adminPayrollAction: saving the divisor", () => {
  it("sends the chosen value and reports done", async () => {
    const result = await adminPayrollAction(
      args({ intent: "divisor-save", divisorConvention: "fixed-30" }),
    );

    expect(result).toEqual({ kind: "divisor-save", state: "done" });
    expect(lastSent("/payroll/settings", "PUT").body).toEqual({ divisorConvention: "fixed-30" });
  });

  it.each(["", "weekly", "30"])(
    "refuses an unknown value (%s) before any request",
    async (value) => {
      const result = await adminPayrollAction(
        args({ intent: "divisor-save", divisorConvention: value }),
      );

      expect(result).toEqual({
        kind: "divisor-save",
        state: "error",
        message: "Pick one of the three options.",
      });
      expect(sentRequests().filter((r) => r.url.includes("/payroll/settings"))).toHaveLength(0);
    },
  );
});

describe("adminPayrollAction: a 403 at the boundary", () => {
  it("shows the owner-only refusal and keeps the person signed in", async () => {
    setRespond((url) => {
      if (url.includes("/payroll/settings")) {
        return jsonResponse(
          {
            error_code: "PAYROLL_OWNER_ONLY",
            message: "Only Ravi Kumar can lock salary.",
          },
          403,
        );
      }
      return ownerResponder(url);
    });

    const result = await adminPayrollAction(
      args({ intent: "divisor-save", divisorConvention: "fixed-30" }),
    );

    expect(result).toEqual({
      kind: "divisor-save",
      state: "error",
      message: "Only Ravi Kumar can lock salary.",
    });
    // The whole point of D9: the refusal must not sign the person out.
    expect(readSession()?.token).toBe("tok-1");
  });

  it("falls back to the shared copy when the refusal carries no sentence", async () => {
    setRespond((url) => {
      if (url.includes("/payroll/settings")) {
        return jsonResponse({ error_code: "PAYROLL_OWNER_ONLY" }, 403);
      }
      return ownerResponder(url);
    });

    const result = await adminPayrollAction(
      args({ intent: "divisor-save", divisorConvention: "fixed-30" }),
    );

    expect(result).toEqual({
      kind: "divisor-save",
      state: "error",
      message: "Only the company owner can approve or lock salary.",
    });
    expect(readSession()?.token).toBe("tok-1");
  });

  it("still treats any other 403 as a dead session", async () => {
    setRespond((url) => {
      if (url.includes("/payroll/settings")) {
        return jsonResponse({ error_code: "FORBIDDEN", message: "Forbidden resource" }, 403);
      }
      return ownerResponder(url);
    });

    let thrown: unknown;
    try {
      await adminPayrollAction(args({ intent: "divisor-save", divisorConvention: "fixed-30" }));
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(Response);
    expect((thrown as Response).headers.get("Location")).toBe("/login");
    expect(readSession()).toBeNull();
  });
});

describe("beActionError: which copy wins", () => {
  it("shows a 4xx body's sentence verbatim", () => {
    const error = new ApiError(422, "Request failed with status 422", "VALIDATION_ERROR", {
      message: "the 2026-11 run opens on day 25 of the month",
    });

    expect(beActionError(error)).toBe("the 2026-11 run opens on day 25 of the month");
  });

  it("shows the owner-only refusal's own sentence", () => {
    const error = new ApiError(403, "Request failed with status 403", "PAYROLL_OWNER_ONLY", {
      message: "Only Ravi Kumar can lock salary.",
    });

    expect(beActionError(error)).toBe("Only Ravi Kumar can lock salary.");
  });

  it("never shows the guard's developer text for a bare 403", () => {
    const error = new ApiError(403, "Request failed with status 403", undefined, {
      message: "Forbidden resource",
    });

    expect(beActionError(error)).toBe("Something went wrong. Please try again.");
  });
});
