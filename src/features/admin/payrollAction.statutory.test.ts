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

describe("adminPayrollAction: PF and ESI", () => {
  it("validates pf-config-save and sends covered as a boolean", async () => {
    expect(
      await run({ intent: "pf-config-save", effectiveFrom: "2026-11-01", covered: "maybe" }),
    ).toEqual({
      kind: "pf-config-save",
      state: "error",
      message: "That save could not be sent. Try again.",
    });
    expect(writes()).toHaveLength(0);

    expect(
      await run({ intent: "pf-config-save", effectiveFrom: "2026-11-01", covered: "false" }),
    ).toEqual({ kind: "pf-config-save", state: "done" });
    expect(writes()[0]?.body).toEqual({ effectiveFrom: "2026-11-01", covered: false });
  });

  it("validates a single pf-exclusion save and sends the excluded flag", async () => {
    expect(await run({ intent: "pf-exclusion-save", userId: "u-a" })).toEqual({
      kind: "pf-exclusion-save",
      state: "error",
      message: "That save could not be sent. Try again.",
    });
    expect(writes()).toHaveLength(0);

    expect(await run({ intent: "pf-exclusion-save", userId: "u-a", excluded: "true" })).toEqual({
      kind: "pf-exclusion-save",
      state: "done",
    });
    const put = writes()[0];
    expect(put?.url?.endsWith("/api/v1/payroll/employees/u-a/pf-exclusion")).toBe(true);
    expect(put?.body).toEqual({ excluded: true });
  });

  it("drops malformed roster changes and refuses an empty PF roster save", async () => {
    expect(await run({ intent: "pf-exclusions-save", change: "u-a:maybe" })).toEqual({
      kind: "pf-exclusions-save",
      state: "error",
      message: "That save could not be sent. Try again.",
    });
    expect(await run({ intent: "pf-exclusions-save", change: ":true" })).toMatchObject({
      kind: "pf-exclusions-save",
      state: "error",
    });
    expect(writes()).toHaveLength(0);
  });

  it("saves each valid PF roster change in order", async () => {
    const result = await run([
      ["intent", "pf-exclusions-save"],
      ["change", "u-a:true"],
      ["change", "u-b:false"],
      ["change", "u-c:maybe"],
    ]);

    expect(result).toEqual({ kind: "pf-exclusions-save", state: "done" });
    expect(writes().map((r) => [r.url.split("/api/v1")[1], r.body])).toEqual([
      ["/payroll/employees/u-a/pf-exclusion", { excluded: true }],
      ["/payroll/employees/u-b/pf-exclusion", { excluded: false }],
    ]);
  });

  it("stops a PF roster save at the first refusal and writes nobody later", async () => {
    setRespond((url) => {
      const pathname = new URL(url).pathname;
      if (pathname.endsWith("/users/me")) return jsonResponse(OWNER);
      if (pathname.includes("/employees/u-b/pf-exclusion")) {
        return jsonResponse(
          { error_code: "VALIDATION_ERROR", message: "u-b's PF record is locked." },
          422,
        );
      }
      return jsonResponse({});
    });
    const result = await run([
      ["intent", "pf-exclusions-save"],
      ["change", "u-a:true"],
      ["change", "u-b:false"],
      ["change", "u-c:true"],
    ]);

    expect(result).toEqual({
      kind: "pf-exclusions-save",
      state: "error",
      message: "u-b's PF record is locked.",
    });
    expect(writes().map((r) => r.url.split("/api/v1")[1])).toEqual([
      "/payroll/employees/u-a/pf-exclusion",
      "/payroll/employees/u-b/pf-exclusion",
    ]);
  });

  it("refuses an invalid ESI config before any wire call and reports the first draft error", async () => {
    expect(
      await run({ intent: "esi-config-save", covered: "true", wageBase: "net", rounding: "up" }),
    ).toEqual({
      kind: "esi-config-save",
      state: "error",
      message: "That save could not be sent. Try again.",
    });
    expect(
      await run({
        intent: "esi-config-save",
        covered: "true",
        wageBase: "basic",
        rounding: "up",
        effectiveFrom: "2026-11-01",
        employeeRate: "abc",
        employerRate: "3.25",
        wageCeiling: "21000",
        dailyWageExemption: "176",
      }),
    ).toEqual({
      kind: "esi-config-save",
      state: "error",
      message: "Enter a percentage from 0 to 100, like 0.75.",
    });
    expect(writes()).toHaveLength(0);
  });

  it("sends the normalised ESI config body with the resolved effective date", async () => {
    const result = await run({
      intent: "esi-config-save",
      covered: "true",
      wageBase: "basic",
      rounding: "up",
      effectiveFrom: "2026-12-19",
      employeeRate: "0.75",
      employerRate: "3.25",
      wageCeiling: "21000",
      dailyWageExemption: "176",
    });

    expect(result).toEqual({ kind: "esi-config-save", state: "done" });
    const put = writes()[0];
    expect(put?.method).toBe("PUT");
    expect(put?.url?.endsWith("/api/v1/payroll/esi-config")).toBe(true);
    expect(put?.body).toEqual({
      effectiveFrom: "2027-01-01",
      covered: true,
      employeeRate: "0.75",
      employerRate: "3.25",
      wageCeiling: "21000.00",
      dailyWageExemption: "176.00",
      wageBase: "basic",
      rounding: "up",
    });
  });

  it("refuses malformed ESI roster changes and saves every valid one", async () => {
    expect(await run({ intent: "esi-exclusions-save", change: "u-a:maybe" })).toEqual({
      kind: "esi-exclusions-save",
      state: "error",
      message: "That save could not be sent. Try again.",
    });
    expect(writes()).toHaveLength(0);

    const result = await run([
      ["intent", "esi-exclusions-save"],
      ["change", "u-a:false"],
      ["change", "u-b:true"],
    ]);

    expect(result).toEqual({ kind: "esi-exclusions-save", state: "done" });
    expect(writes().map((r) => [r.url.split("/api/v1")[1], r.body])).toEqual([
      ["/payroll/employees/u-a/esi-exclusion", { excluded: false }],
      ["/payroll/employees/u-b/esi-exclusion", { excluded: true }],
    ]);
  });

  it("stops an ESI roster save at the first refusal and writes nobody later", async () => {
    setRespond((url) => {
      const pathname = new URL(url).pathname;
      if (pathname.endsWith("/users/me")) return jsonResponse(OWNER);
      if (pathname.includes("/employees/u-b/esi-exclusion")) {
        return jsonResponse(
          { error_code: "VALIDATION_ERROR", message: "u-b's ESI record is locked." },
          422,
        );
      }
      return jsonResponse({});
    });
    const result = await run([
      ["intent", "esi-exclusions-save"],
      ["change", "u-a:false"],
      ["change", "u-b:true"],
      ["change", "u-c:false"],
    ]);

    expect(result).toEqual({
      kind: "esi-exclusions-save",
      state: "error",
      message: "u-b's ESI record is locked.",
    });
    expect(writes().map((r) => r.url.split("/api/v1")[1])).toEqual([
      "/payroll/employees/u-a/esi-exclusion",
      "/payroll/employees/u-b/esi-exclusion",
    ]);
  });

  it("refuses an unknown intent with the default error result and no request", async () => {
    expect(await run({ intent: "mystery" })).toEqual({
      kind: "divisor-save",
      state: "error",
      message: "That save could not be sent. Try again.",
    });
    expect(writes()).toHaveLength(0);
  });
});
