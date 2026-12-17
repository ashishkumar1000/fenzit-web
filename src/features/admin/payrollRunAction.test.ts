import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import type { ActionFunctionArgs } from "react-router";
import { waitFor } from "@testing-library/react";
import type { PayrollRunView } from "./payrollRunApi";
import { getToastsSnapshot, resetToastsForTests } from "../../components/ui/toastStore";
import { adminPayrollRunAction } from "./payrollRunAction";
import {
  resetPayrollRunWatcherForTests,
  setPayrollRunWatcherDelaysForTests,
} from "./payrollRunWatcher";
import { writeSession } from "../../services/session";
import {
  clearApiBase,
  installFetchMock,
  jsonResponse,
  restoreFetchMock,
  sentRequests,
  setRespond,
  useApiBase,
} from "../../testing/fetchMock";

// The runs/lock/override intents of the payroll action: each validates its
// month, employee/field and rows before the wire, forwards the exact body,
// redirects to the locked month so the receipt stays in view, and keeps the
// intent's own error kind on a refusal.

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

const BAD_SEND = "That save could not be sent. Try again.";

function formArgs(fields: Record<string, string>): ActionFunctionArgs {
  return {
    request: new Request("https://api.test.example/admin/company/payroll", {
      method: "POST",
      body: new URLSearchParams(fields),
    }),
    params: {},
    context: {},
  } as unknown as ActionFunctionArgs;
}

async function run(
  fields: Record<string, string>,
): Promise<Awaited<ReturnType<typeof adminPayrollRunAction>>> {
  const args = formArgs(fields);
  const form = await args.request.formData();
  return adminPayrollRunAction(args, form);
}

function okResponder(): (url: string) => Response {
  return (url) => {
    if (new URL(url).pathname.endsWith("/users/me")) return jsonResponse(OWNER);
    return jsonResponse({});
  };
}

function failing(path: string, body: Record<string, unknown>): void {
  setRespond((url) => {
    const pathname = new URL(url).pathname;
    if (pathname.endsWith("/users/me")) return jsonResponse(OWNER);
    if (pathname.includes(path)) return jsonResponse(body, 422);
    return jsonResponse({});
  });
}

function writes(): ReturnType<typeof sentRequests> {
  return sentRequests().filter((r) => !r.url.endsWith("/users/me"));
}

async function thrownResponse(promise: Promise<unknown>): Promise<Response> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof Response) return error;
    throw error;
  }
  throw new Error("expected a redirect response");
}

beforeAll(() => useApiBase());
afterAll(() => clearApiBase());

beforeEach(() => {
  installFetchMock();
  writeSession({ token: "tok-1", name: "Ravi" });
  setRespond(okResponder());
  resetPayrollRunWatcherForTests();
  resetToastsForTests();
});

afterEach(() => {
  restoreFetchMock();
  resetPayrollRunWatcherForTests();
  resetToastsForTests();
  window.localStorage.clear();
});

describe("adminPayrollRunAction: run-trigger", () => {
  it("posts the month and reports done", async () => {
    setRespond((url) => {
      const pathname = new URL(url).pathname;
      if (pathname.endsWith("/users/me")) return jsonResponse(OWNER);
      return jsonResponse({ id: "run-1", month: "2026-11", status: "completed" });
    });

    const result = await run({ intent: "run-trigger", month: "2026-11" });

    expect(result).toEqual({ kind: "run-trigger", state: "done" });
    const post = writes()[0];
    expect(post?.method).toBe("POST");
    expect(post?.url.endsWith("/api/v1/payroll/runs")).toBe(true);
    expect(post?.body).toEqual({ month: "2026-11" });
    expect(post?.headers.get("Authorization")).toBe("Bearer tok-1");
  });

  it.each(["", "2026-13", "2026-1", "not-a-month"])(
    "refuses a malformed month (%s) before any request",
    async (month) => {
      const result = await run({ intent: "run-trigger", month });

      expect(result).toEqual({
        kind: "run-trigger",
        state: "error",
        message: "Pick a real month to run payroll for.",
      });
      expect(writes()).toHaveLength(0);
    },
  );

  it("shows a refusal sentence from the wire verbatim", async () => {
    failing("/payroll/runs", {
      error_code: "VALIDATION_ERROR",
      message: "This month cannot be run until the salary month is locked.",
    });
    const result = await run({ intent: "run-trigger", month: "2026-11" });

    expect(result).toEqual({
      kind: "run-trigger",
      state: "error",
      message: "This month cannot be run until the salary month is locked.",
    });
  });

  it("starts the watcher for a queued run and toasts when the first poll completes", async () => {
    const queued: PayrollRunView = {
      id: "run-1",
      month: "2026-11",
      status: "queued",
      summary: null,
      errorMessage: null,
      startedAt: null,
      finishedAt: null,
    };
    const completed: PayrollRunView = {
      ...queued,
      status: "completed",
      summary: {
        month: "2026-11",
        employees: 1,
        payslips: 1,
        skips: [],
        warnings: [],
        offCycle: { staged: 0, applied: 0, orphaned: [] },
        recovery: { outstandingBefore: "0.00", outstandingAfter: "0.00", raisedThisRun: "0.00" },
      },
      startedAt: "2026-11-25T03:10:00Z",
      finishedAt: "2026-11-25T03:12:00Z",
    };
    setPayrollRunWatcherDelaysForTests(5, 1_000);
    setRespond((url) => {
      if (new URL(url).pathname.endsWith("/users/me")) return jsonResponse(OWNER);
      const last = sentRequests().at(-1);
      return last?.method === "POST" ? jsonResponse(queued) : jsonResponse([completed]);
    });

    const result = await run({ intent: "run-trigger", month: "2026-11" });

    expect(result).toEqual({ kind: "run-trigger", state: "done" });
    await waitFor(
      () =>
        expect(
          sentRequests().some((r) => r.method === "GET" && r.url.endsWith("/api/v1/payroll/runs")),
        ).toBe(true),
      { timeout: 1_000 },
    );
    await waitFor(
      () =>
        expect(
          getToastsSnapshot().some((toast) => toast.message.includes("1 salary slips created")),
        ).toBe(true),
      { timeout: 1_000 },
    );
  });

  it("refuses a non-owner before posting any run", async () => {
    setRespond((url) => {
      if (new URL(url).pathname.endsWith("/users/me")) {
        return jsonResponse({ ...OWNER, role: "employee", isOwner: false });
      }
      return jsonResponse({});
    });
    const response = await thrownResponse(run({ intent: "run-trigger", month: "2026-11" }));

    expect(response.headers.get("Location")).toBe("/admin?denied=%2Fadmin%2Fcompany%2Fpayroll");
    expect(writes()).toHaveLength(0);
  });
});

describe("adminPayrollRunAction: lock-month", () => {
  it("posts the month and redirects to the locked month's receipt", async () => {
    const result = await run({ intent: "lock-month", month: "2026-11" });

    expect(result).toBeInstanceOf(Response);
    expect((result as Response).headers.get("Location")).toBe(
      "/admin/company/payroll?tab=runs&month=2026-11",
    );
    const post = writes()[0];
    expect(post?.method).toBe("POST");
    expect(post?.url.endsWith("/api/v1/payroll/months/2026-11/lock")).toBe(true);
    expect(post?.body).toEqual({});
  });

  it("refuses a malformed month before locking anything", async () => {
    expect(await run({ intent: "lock-month", month: "2026-00" })).toEqual({
      kind: "lock-month",
      state: "error",
      message: BAD_SEND,
    });
    expect(writes()).toHaveLength(0);
  });
});
