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

// The payroll action's config intents: each one validates the form before any
// wire call, parses the structure lines into the exact AST contract, and
// forwards the normalised JSON body to the matching endpoint. A failure keeps
// the intent's own result kind so its panel can show the error inline.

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

type Field = [string, string];

function args(fields: Record<string, string> | Field[]): ActionFunctionArgs {
  const pairs = Array.isArray(fields) ? fields : Object.entries(fields);
  return {
    request: new Request("https://api.test.example/admin/company/payroll", {
      method: "POST",
      body: new URLSearchParams(pairs),
    }),
    params: {},
    context: {},
  } as unknown as ActionFunctionArgs;
}

const run = (fields: Record<string, string> | Field[]) => adminPayrollAction(args(fields));

function okResponder(): (url: string) => Response {
  return (url) => {
    if (new URL(url).pathname.endsWith("/users/me")) return jsonResponse(OWNER);
    return jsonResponse({});
  };
}

function failing(path: string, status: number, body: Record<string, unknown>): void {
  setRespond((url) => {
    const pathname = new URL(url).pathname;
    if (pathname.endsWith("/users/me")) return jsonResponse(OWNER);
    if (pathname.includes(path)) return jsonResponse(body, status);
    return jsonResponse({});
  });
}

/** Business requests only (the access check is not part of the assertion). */
function writes(): ReturnType<typeof sentRequests> {
  return sentRequests().filter((r) => !r.url.endsWith("/users/me"));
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

describe("adminPayrollAction: deduction heads", () => {
  it.each([
    [
      "blank name",
      { intent: "head-save", kind: "flat", amount: "100", effectiveFrom: "2026-11-01" },
    ],
    [
      "bad amount",
      {
        intent: "head-save",
        name: "Canteen",
        kind: "flat",
        amount: "abc",
        effectiveFrom: "2026-11-01",
      },
    ],
    [
      "bad date",
      {
        intent: "head-save",
        name: "Canteen",
        kind: "flat",
        amount: "100",
        effectiveFrom: "01-11-2026",
      },
    ],
  ])("refuses head-save with %s", async (_label, fields) => {
    expect(await run(fields)).toEqual({
      kind: "head-save",
      state: "error",
      message: "Enter a name, an amount and a real date to save the deduction.",
    });
    expect(writes()).toHaveLength(0);
  });

  it("requires a valid basis for a percentage head and sends a flat head without one", async () => {
    expect(
      await run({
        intent: "head-save",
        name: "Union",
        kind: "percent",
        amount: "2",
        basis: "net",
        effectiveFrom: "2026-11-01",
      }),
    ).toEqual({
      kind: "head-save",
      state: "error",
      message: "A percentage deduction comes off Basic salary or Gross pay.",
    });

    expect(
      await run({
        intent: "head-save",
        name: "Canteen",
        kind: "flat",
        amount: "500",
        effectiveFrom: "2026-11-01",
      }),
    ).toEqual({ kind: "head-save", state: "done" });
    expect(writes()[0]?.body).toEqual({
      name: "Canteen",
      kind: "flat",
      amount: "500.00",
      effectiveFrom: "2026-11-01",
    });
  });

  it("validates head-update's id, amount and percentage basis", async () => {
    expect(await run({ intent: "head-update", kind: "flat", amount: "100" })).toEqual({
      kind: "head-update",
      state: "error",
      message: "Enter an amount to save the deduction.",
    });
    expect(await run({ intent: "head-update", headId: "h-1", kind: "flat", amount: "" })).toEqual({
      kind: "head-update",
      state: "error",
      message: "Enter an amount to save the deduction.",
    });
    expect(
      await run({ intent: "head-update", headId: "h-1", kind: "percent", amount: "2" }),
    ).toEqual({
      kind: "head-update",
      state: "error",
      message: "A percentage deduction comes off Basic salary or Gross pay.",
    });

    expect(
      await run({
        intent: "head-update",
        headId: "h-1",
        kind: "percent",
        amount: "2",
        basis: "gross",
      }),
    ).toEqual({ kind: "head-update", state: "done" });
    const put = writes()[0];
    expect(put?.method).toBe("PUT");
    expect(put?.url?.endsWith("/api/v1/payroll/deduction-heads/h-1")).toBe(true);
    expect(put?.body).toEqual({ kind: "percent", amount: "2.00", basis: "gross" });
  });

  it("requires the explicit confirm box for head-delete and head-deactivate", async () => {
    expect(await run({ intent: "head-delete", headId: "h-1" })).toEqual({
      kind: "head-delete",
      state: "error",
      message: "Tick the box to delete the deduction.",
    });
    expect(await run({ intent: "head-deactivate", headId: "h-1" })).toEqual({
      kind: "head-deactivate",
      state: "error",
      message: "Tick the box to stop the deduction.",
    });
    expect(await run({ intent: "head-resume", headId: "" })).toEqual({
      kind: "head-resume",
      state: "error",
      message: "That save could not be sent. Try again.",
    });
    expect(writes()).toHaveLength(0);

    const deleted = await run({ intent: "head-delete", headId: "h-1", confirm: "true" });
    const deactivated = await run({
      intent: "head-deactivate",
      headId: "h-1",
      confirm: "true",
    });
    expect(deleted).toEqual({ kind: "head-delete", state: "done" });
    expect(deactivated).toEqual({ kind: "head-deactivate", state: "done" });
    expect(writes()[0]?.method).toBe("DELETE");
    expect(writes()[0]?.url.endsWith("/api/v1/payroll/deduction-heads/h-1?confirm=true")).toBe(
      true,
    );
    expect(writes()[1]?.url.endsWith("/api/v1/payroll/deduction-heads/h-1/deactivate")).toBe(true);
    expect(writes()[1]?.body).toEqual({ confirm: true });
  });

  it("resumes a stopped head through its own PUT route and reports done", async () => {
    const result = await run({ intent: "head-resume", headId: "h-1" });

    expect(result).toEqual({ kind: "head-resume", state: "done" });
    const put = writes()[0];
    expect(put?.method).toBe("PUT");
    expect(put?.url?.endsWith("/api/v1/payroll/deduction-heads/h-1/resume")).toBe(true);
    expect(put?.body).toBeUndefined();
  });

  it.each([
    ["head-resume", "/deduction-heads"],
    ["head-delete", "/deduction-heads"],
    ["head-deactivate", "/deduction-heads"],
  ] as const)("keeps %s's own error kind when the wire refuses", async (intent, path) => {
    failing(path, 422, { error_code: "VALIDATION_ERROR", message: "Head refused." });
    const fields: Record<string, string> = {
      intent,
      headId: "h-1",
      confirm: "true",
    };

    expect(await run(fields)).toMatchObject({
      kind: intent,
      state: "error",
      message: "Head refused.",
    });
  });
});
