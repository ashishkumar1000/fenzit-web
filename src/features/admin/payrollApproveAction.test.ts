import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import type { ActionFunctionArgs } from "react-router";
import { adminPayrollAction } from "./payrollAction";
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
import { lastSent } from "../../testing/payrollPageKit";

// 28-19: the approve-run intent. The page never decides who may approve; the
// action posts the run id, and every refusal is the backend's.

const USER = (isOwner: boolean) => ({
  id: "u-owner",
  role: "company_admin",
  name: "Ravi Kumar",
  platformAdmin: false,
  email: null,
  countryCode: "+91",
  phoneNumber: "9900000001",
  employeeCode: null,
  status: "active",
  isOwner,
});

function respond(approve: Response, isOwner = true) {
  setRespond((url) => {
    const path = new URL(url).pathname;
    if (path.endsWith("/users/me")) return jsonResponse(USER(isOwner));
    if (path.endsWith("/approve")) return approve;
    return jsonResponse({});
  });
}

const args = (fields: Record<string, string>): ActionFunctionArgs =>
  ({
    request: new Request("https://api.test.example/admin/company/payroll", {
      method: "POST",
      body: new URLSearchParams(fields),
    }),
    params: {},
    context: {},
  }) as unknown as ActionFunctionArgs;

const approvals = () => sentRequests().filter((r) => r.url.endsWith("/approve"));

beforeAll(() => useApiBase());
afterAll(() => clearApiBase());
beforeEach(() => {
  installFetchMock();
  writeSession({ token: "tok-1", name: "Ravi" });
});
afterEach(() => {
  restoreFetchMock();
  window.localStorage.clear();
});

describe("adminPayrollAction: approve-run", () => {
  it("posts the run id to its own approve route and reports done", async () => {
    respond(jsonResponse({ id: "run-1" }));
    const result = await adminPayrollAction(args({ intent: "approve-run", runId: "run-1" }));
    expect(result).toEqual({ kind: "approve-run", state: "done" });
    expect(lastSent("/payroll/runs/run-1/approve", "POST").method).toBe("POST");
  });

  it("encodes the run id so it cannot change the path", async () => {
    respond(jsonResponse({ id: "x" }));
    await adminPayrollAction(args({ intent: "approve-run", runId: "a/b?c" }));
    expect(approvals()[0].url).toContain("/payroll/runs/a%2Fb%3Fc/approve");
  });

  it.each([
    ["missing", {}],
    ["blank", { runId: "   " }],
  ])("a %s run id is refused before any request", async (_label, fields) => {
    respond(jsonResponse({}));
    const result = await adminPayrollAction(args({ intent: "approve-run", ...fields }));
    expect(result).toMatchObject({ kind: "approve-run", state: "error" });
    expect(approvals()).toHaveLength(0);
  });

  it.each([
    ["PAYROLL_RUN_STALE", 409, /calculated again/i],
    ["PAYROLL_OWNER_ONLY", 403, /Only the company owner can approve or lock salary/i],
    ["PAYROLL_RUN_NOT_APPROVED", 409, /needs to approve/i],
  ])("maps %s to its copy and keeps the person signed in", async (code, status, copy) => {
    // A body without a sentence falls back to the shared copy for the code.
    respond(jsonResponse({ error_code: code }, status));
    const result = await adminPayrollAction(args({ intent: "approve-run", runId: "run-1" }));
    expect(result).toMatchObject({ kind: "approve-run", state: "error" });
    expect((result as { message: string }).message).toMatch(copy);
    expect(window.localStorage.length).toBeGreaterThan(0);
  });

  it("shows the backend's own sentence for a 409 verbatim", async () => {
    respond(
      jsonResponse(
        {
          error_code: "PAYROLL_EXTRAS_NOT_IN_RUN",
          message: "1 extra payment is not in the last run",
        },
        409,
      ),
    );
    const result = await adminPayrollAction(args({ intent: "approve-run", runId: "run-1" }));
    expect(result).toEqual({
      kind: "approve-run",
      state: "error",
      message: "1 extra payment is not in the last run",
    });
  });

  it("a non-owner admin is not blocked by the web: the backend refuses and its sentence shows", async () => {
    respond(
      jsonResponse(
        { error_code: "PAYROLL_OWNER_ONLY", message: "Only Ravi Kumar can approve salary" },
        403,
      ),
      false,
    );
    const result = await adminPayrollAction(args({ intent: "approve-run", runId: "run-1" }));
    expect(approvals()).toHaveLength(1);
    expect(result).toEqual({
      kind: "approve-run",
      state: "error",
      message: "Only Ravi Kumar can approve salary",
    });
  });
});
