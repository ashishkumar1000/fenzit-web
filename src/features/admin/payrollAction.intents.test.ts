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

describe("adminPayrollAction: component intents", () => {
  it("creates a component, sending isBasic only when ticked", async () => {
    const named = await run({ intent: "component-create", name: " HRA " });
    const basic = await run({ intent: "component-create", name: "Basic", isBasic: "true" });

    expect(named).toEqual({ kind: "component-create", state: "done" });
    expect(basic).toEqual({ kind: "component-create", state: "done" });
    expect(writes()[0]?.body).toEqual({ name: "HRA" });
    expect(writes()[1]?.body).toEqual({ name: "Basic", isBasic: true });
    expect(writes()[0]?.method).toBe("POST");
    expect(writes()[0]?.url.endsWith("/api/v1/payroll/components")).toBe(true);
    expect(writes()[0]?.headers.get("Authorization")).toBe("Bearer tok-1");
  });

  it("refuses an unnamed component before any request", async () => {
    expect(await run({ intent: "component-create", name: "  " })).toEqual({
      kind: "component-create",
      state: "error",
      message: "Name the component to save it.",
    });
    expect(writes()).toHaveLength(0);
  });

  it("refuses an update with nothing to change and carries the component id on refusal", async () => {
    expect(await run({ intent: "component-update", componentId: "c-1" })).toEqual({
      kind: "component-update",
      state: "error",
      componentId: "c-1",
      message: "That save could not be sent. Try again.",
    });
    expect(writes()).toHaveLength(0);

    expect(await run({ intent: "component-update", componentId: "", active: "true" })).toEqual({
      kind: "component-update",
      state: "error",
      componentId: "",
      message: "That save could not be sent. Try again.",
    });

    failing("/components/c-1", 422, { error_code: "VALIDATION_ERROR", message: "Name taken." });
    const refused = await run({ intent: "component-update", componentId: "c-1", active: "false" });
    expect(refused).toEqual({
      kind: "component-update",
      state: "error",
      componentId: "c-1",
      message: "Name taken.",
    });
  });

  it("sends only the changed flags of a component update", async () => {
    const result = await run({
      intent: "component-update",
      componentId: "c-1",
      name: "  New name  ",
      isBasic: "true",
      active: "false",
    });

    expect(result).toEqual({ kind: "component-update", state: "done", componentId: "c-1" });
    const patch = writes().find((r) => r.method === "PATCH");
    expect(patch?.url?.endsWith("/api/v1/payroll/components/c-1")).toBe(true);
    expect(patch?.body).toEqual({ name: "New name", isBasic: true, active: false });
  });
});

describe("adminPayrollAction: structure-save", () => {
  it("validates the employee and date shape before reading the lines", async () => {
    const cases: Array<Record<string, string>> = [
      { intent: "structure-save", effectiveFrom: "2026-11-01" },
      { intent: "structure-save", userId: "u-a", effectiveFrom: "2026-11" },
    ];
    for (const fields of cases) {
      expect(await run(fields)).toEqual({
        kind: "structure-save",
        state: "error",
        message: "Pick a real date and an employee to save.",
      });
    }
    expect(writes()).toHaveLength(0);
  });

  it.each([
    ["malformed json", "{"],
    ["empty list", "[]"],
    ["not an array", "{}"],
    ["missing amount and formula", JSON.stringify([{ componentId: "c-basic" }])],
    [
      "duplicate component",
      JSON.stringify([
        { componentId: "c-basic", amount: "1" },
        { componentId: "c-basic", amount: "2" },
      ]),
    ],
    [
      "unknown formula kind",
      JSON.stringify([{ componentId: "c-basic", formula: { kind: "mystery" } }]),
    ],
    [
      "amount and formula together",
      JSON.stringify([
        { componentId: "c-basic", amount: "100", formula: { kind: "const", value: 1 } },
      ]),
    ],
    [
      "more than 100 lines",
      JSON.stringify(
        Array.from({ length: 101 }, (_, index) => ({
          componentId: `c-${index}`,
          amount: "100",
        })),
      ),
    ],
    ["bad amount text", JSON.stringify([{ componentId: "c-basic", amount: "abc" }])],
    ["empty amount text", JSON.stringify([{ componentId: "c-basic", amount: "" }])],
    [
      "bad binary operator",
      JSON.stringify([
        {
          componentId: "c-basic",
          formula: {
            kind: "binary",
            op: "^",
            left: { kind: "const", value: 1 },
            right: { kind: "const", value: 2 },
          },
        },
      ]),
    ],
    [
      "non-finite const value",
      '[{"componentId":"c-basic","formula":{"kind":"const","value":1e999}}]',
    ],
    [
      "non-finite percent value",
      '[{"componentId":"c-basic","formula":{"kind":"percent-of","percent":1e999,"of":{"kind":"component","componentId":"c-basic"}}}]',
    ],
    [
      "empty component id in formula",
      JSON.stringify([
        {
          componentId: "c-basic",
          formula: {
            kind: "percent-of",
            percent: 10,
            of: { kind: "component", componentId: "" },
          },
        },
      ]),
    ],
  ])("refuses %s lines before any request", async (_label, lines) => {
    const result = await run({
      intent: "structure-save",
      userId: "u-a",
      effectiveFrom: "2026-11-01",
      lines,
    });

    expect(result).toEqual({
      kind: "structure-save",
      state: "error",
      message: "That structure could not be sent. Try again.",
    });
    expect(writes()).toHaveLength(0);
  });

  it("normalises amounts and sends formula lines to the member's structure route", async () => {
    const lines = JSON.stringify([
      { componentId: "c-basic", amount: "30000" },
      {
        componentId: "c-hra",
        formula: {
          kind: "binary",
          op: "+",
          left: {
            kind: "percent-of",
            percent: 40,
            of: { kind: "component", componentId: "c-basic" },
          },
          right: { kind: "const", value: 1000 },
        },
      },
    ]);

    const result = await run({
      intent: "structure-save",
      userId: "u-a",
      effectiveFrom: "2026-11-01",
      lines,
    });

    expect(result).toEqual({ kind: "structure-save", state: "done" });
    const put = writes()[0];
    expect(put?.method).toBe("PUT");
    expect(put?.url?.endsWith("/api/v1/members/u-a/salary-structures")).toBe(true);
    expect(put?.body).toEqual({
      effectiveFrom: "2026-11-01",
      lines: [
        { componentId: "c-basic", amount: "30000.00" },
        {
          componentId: "c-hra",
          formula: {
            kind: "binary",
            op: "+",
            left: {
              kind: "percent-of",
              percent: 40,
              of: { kind: "component", componentId: "c-basic" },
            },
            right: { kind: "const", value: 1000 },
          },
        },
      ],
    });
  });
});
