import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import type { ActionFunctionArgs } from "react-router";
import { adminPayrollRunAction } from "./payrollRunAction";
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
});
afterEach(() => {
  restoreFetchMock();
  window.localStorage.clear();
});

describe("adminPayrollRunAction: override-set", () => {
  it("validates field, employee, month and amount before any write", async () => {
    expect(
      await run({
        intent: "override-set",
        userId: "u-a",
        month: "2026-11",
        field: "net",
        amount: "100",
      }),
    ).toEqual({ kind: "override-set", state: "error", message: BAD_SEND });
    expect(
      await run({ intent: "override-set", month: "2026-11", field: "tds", amount: "100" }),
    ).toEqual({
      kind: "override-set",
      state: "error",
      message: "Pick an employee, a month and an amount to set the override.",
    });
    expect(
      await run({
        intent: "override-set",
        userId: "u-a",
        month: "2026-13",
        field: "tds",
        amount: "100",
      }),
    ).toMatchObject({ kind: "override-set", state: "error" });
    expect(
      await run({
        intent: "override-set",
        userId: "u-a",
        month: "2026-11",
        field: "tds",
        amount: "abc",
      }),
    ).toMatchObject({ kind: "override-set", state: "error" });
    expect(writes()).toHaveLength(0);
  });

  it("puts the normalised amount, field, month and acknowledgment on the employee's path", async () => {
    const result = await run({
      intent: "override-set",
      userId: "u-a",
      month: "2026-11",
      field: "pf_employee",
      amount: "1200",
      acknowledgedLiability: "true",
    });

    expect(result).toEqual({ kind: "override-set", state: "done" });
    const put = writes()[0];
    expect(put?.method).toBe("PUT");
    expect(put?.url.endsWith("/api/v1/payroll/employees/u-a/run-override")).toBe(true);
    expect(put?.body).toEqual({
      month: "2026-11",
      field: "pf_employee",
      amount: "1200.00",
      acknowledgedLiability: true,
    });
  });
});

describe("adminPayrollRunAction: override-clear and clear-all", () => {
  it("validates override-clear's field, employee and month", async () => {
    expect(
      await run({ intent: "override-clear", userId: "u-a", month: "2026-11", field: "net" }),
    ).toEqual({ kind: "override-clear", state: "error", message: BAD_SEND });
    expect(await run({ intent: "override-clear", month: "2026-11", field: "tds" })).toEqual({
      kind: "override-clear",
      state: "error",
      message: BAD_SEND,
    });
    expect(
      await run({ intent: "override-clear", userId: "u-a", month: "bad", field: "tds" }),
    ).toEqual({ kind: "override-clear", state: "error", message: BAD_SEND });
    expect(writes()).toHaveLength(0);
  });

  it("deletes the one override with month and field on the query", async () => {
    setRespond((url) => {
      const pathname = new URL(url).pathname;
      if (pathname.endsWith("/users/me")) return jsonResponse(OWNER);
      return new Response(null, { status: 204 });
    });

    const result = await run({
      intent: "override-clear",
      userId: "u-a",
      month: "2026-11",
      field: "esi_employee",
    });

    expect(result).toEqual({ kind: "override-clear", state: "done" });
    const del = writes()[0];
    expect(del?.method).toBe("DELETE");
    expect(del?.url).toContain("/api/v1/payroll/employees/u-a/run-override?");
    expect(del?.url).toContain("month=2026-11");
    expect(del?.url).toContain("field=esi_employee");
  });

  it("refuses clear-all for a malformed month, non-array JSON and empty rows", async () => {
    for (const rows of ["not json", "{}", "[]", JSON.stringify([{ userId: "", field: "tds" }])]) {
      expect(await run({ intent: "override-clear-all", month: "2026-11", rows })).toEqual({
        kind: "override-clear-all",
        state: "error",
        message: "There is nothing to reset for this month any more.",
      });
    }
    expect(await run({ intent: "override-clear-all", month: "bad", rows: "[]" })).toEqual({
      kind: "override-clear-all",
      state: "error",
      message: BAD_SEND,
    });
    expect(writes()).toHaveLength(0);
  });

  it("skips unknown rows and deletes each real one in order", async () => {
    setRespond((url) => {
      const pathname = new URL(url).pathname;
      if (pathname.endsWith("/users/me")) return jsonResponse(OWNER);
      return new Response(null, { status: 204 });
    });
    const rows = JSON.stringify([
      { userId: "u-a", field: "tds" },
      null,
      { userId: "u-b", field: "unknown" },
      { userId: 7, field: "tds" },
      { userId: "u-b", field: "pf_employee" },
    ]);

    const result = await run({ intent: "override-clear-all", month: "2026-11", rows });

    expect(result).toEqual({ kind: "override-clear-all", state: "done" });
    expect(writes().map((r) => r.url.split("/api/v1")[1])).toEqual([
      "/payroll/employees/u-a/run-override?month=2026-11&field=tds",
      "/payroll/employees/u-b/run-override?month=2026-11&field=pf_employee",
    ]);
  });

  it("keeps override-clear-all's error kind when the wire refuses", async () => {
    failing("/run-override", { error_code: "VALIDATION_ERROR", message: "Month is locked." });
    const result = await run({
      intent: "override-clear-all",
      month: "2026-11",
      rows: JSON.stringify([{ userId: "u-a", field: "tds" }]),
    });

    expect(result).toEqual({
      kind: "override-clear-all",
      state: "error",
      message: "Month is locked.",
    });
  });

  it("refuses an unknown intent with the default run-trigger error kind", async () => {
    expect(await run({ intent: "mystery" })).toEqual({
      kind: "run-trigger",
      state: "error",
      message: BAD_SEND,
    });
    expect(writes()).toHaveLength(0);
  });

  it("still refuses a non-owner before any run write", async () => {
    setRespond((url) => {
      const pathname = new URL(url).pathname;
      if (pathname.endsWith("/users/me")) {
        return jsonResponse({ ...OWNER, role: "employee", isOwner: false });
      }
      return jsonResponse({});
    });
    const response = await thrownResponse(run({ intent: "run-trigger", month: "2026-11" }));

    expect(response.headers.get("Location")).toBe("/admin?denied=%2Fadmin%2Fcompany%2Fpayroll");
    expect(writes()).toHaveLength(0);
  });
});
