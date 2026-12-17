import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { loadAuditTab, loadRunsTab } from "./payrollRunLoaders";
import { readSession, writeSession } from "../../services/session";
import {
  clearApiBase,
  installFetchMock,
  jsonResponse,
  restoreFetchMock,
  setRespond,
  useApiBase,
} from "../../testing/fetchMock";

// Failure boundaries of the Runs and Audit loaders: a dead session (401 or
// any other auth refusal) clears the token and redirects to login, an aborted
// navigation rethrows so the router drops it, and any other thrown read
// becomes the tab's own failed state rather than a guessed month or empty tab.

const MONTH = {
  month: "2026-11",
  runnableMonth: "2026-11",
  canRun: true,
  runBlockedReason: null,
  reminderPhase: "due",
  pendingLeaveRequests: 0,
  missingCheckouts: 0,
  divisorConvention: "fixed-26",
  lastRunDivisor: null,
  locked: false,
  canLock: true,
  lockBlockedReason: null,
  ownerName: "Ravi Kumar",
};

function runRequest(signal?: AbortSignal, search = ""): Request {
  return new Request(`https://api.test.example/admin/company/payroll?tab=runs${search}`, {
    signal,
  });
}

function auditRequest(): Request {
  return new Request("https://api.test.example/admin/company/payroll?tab=audit");
}

function respond(url: string): Response {
  const pathname = new URL(url).pathname;
  if (pathname.endsWith("/payroll/months/current")) return jsonResponse(MONTH);
  if (pathname.endsWith("/payroll/runs")) return jsonResponse([]);
  if (pathname.endsWith("/members")) return jsonResponse([]);
  if (pathname.endsWith("/payroll/run-overrides"))
    return jsonResponse({ month: "2026-11", overrides: [] });
  if (pathname.endsWith("/payroll/audit")) return jsonResponse([]);
  return jsonResponse({});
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
  setRespond(respond);
});

afterEach(() => {
  restoreFetchMock();
  window.localStorage.clear();
});

describe("loadRunsTab: thrown reads and session loss", () => {
  it("turns a failed runs-list read into the runs tab's failed state", async () => {
    setRespond((url) => {
      if (new URL(url).pathname.endsWith("/payroll/runs")) {
        return jsonResponse({ error_code: "INTERNAL_ERROR" }, 500);
      }
      return respond(url);
    });

    const data = await loadRunsTab(runRequest(), "tok-1", "runs");

    expect(data).toEqual({ state: "failed", tab: "runs" });
  });

  it("clears the session and redirects on a 401 runs-list read", async () => {
    setRespond((url) => {
      if (new URL(url).pathname.endsWith("/payroll/runs")) {
        return jsonResponse({ error_code: "UNAUTHORIZED" }, 401);
      }
      return respond(url);
    });

    const response = await thrownResponse(loadRunsTab(runRequest(), "tok-1", "runs"));

    expect(response.headers.get("Location")).toBe("/login");
    expect(readSession()).toBeNull();
  });

  it("rethrows an aborted navigation instead of turning it into a failure", async () => {
    const controller = new AbortController();
    controller.abort();
    setRespond((url) => {
      if (new URL(url).pathname.endsWith("/payroll/runs")) {
        return jsonResponse({ error_code: "INTERNAL_ERROR" }, 500);
      }
      return respond(url);
    });

    let thrown: unknown;
    try {
      await loadRunsTab(runRequest(controller.signal), "tok-1", "runs");
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeDefined();
    expect(thrown).not.toEqual({ state: "failed", tab: "runs" });
  });
});

describe("loadAuditTab: thrown reads and session loss", () => {
  it("keeps the audit tab's entries and members slices when both reads fail", async () => {
    setRespond(() => jsonResponse({ error_code: "INTERNAL_ERROR" }, 500));

    const data = await loadAuditTab(auditRequest(), "tok-1", "audit");

    expect(data).toEqual({
      state: "ok",
      tab: "audit",
      entries: { ok: false },
      members: { ok: false },
    });
  });

  it("clears the session and redirects when the audit read hits a 403", async () => {
    setRespond((url) => {
      if (new URL(url).pathname.endsWith("/payroll/audit")) {
        return jsonResponse({ error_code: "FORBIDDEN" }, 403);
      }
      return respond(url);
    });

    const response = await thrownResponse(loadAuditTab(auditRequest(), "tok-1", "audit"));

    expect(response.headers.get("Location")).toBe("/login");
    expect(readSession()).toBeNull();
  });
});
