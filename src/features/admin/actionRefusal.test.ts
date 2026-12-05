import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import type { ActionFunctionArgs } from "react-router";
import { withActionError } from "./adminBrowseLoaders";
import { adminPayrollAction, withPayrollError } from "./payrollAction";
import { ApiError } from "../../services/api";
import { readSession, writeSession } from "../../services/session";
import {
  clearApiBase,
  installFetchMock,
  jsonResponse,
  restoreFetchMock,
  setRespond,
  useApiBase,
} from "../../testing/fetchMock";

// A pay-authority refusal (28-20): a 403 whose body is the BE's own sentence is
// shown with the form kept and the session intact. The guard's generic 403 and
// a 401 still mean a dead session. A 5xx keeps the shared copy.

const SENTENCE = "Only the first admin above them or the owner can change this";
const live = new AbortController().signal;
const api = (status: number, body: unknown, code = "FORBIDDEN") =>
  new ApiError(status, "technical", code, body);

function redirectTarget(run: () => unknown): string | null {
  try {
    run();
  } catch (thrown) {
    return thrown instanceof Response ? thrown.headers.get("Location") : null;
  }
  return null;
}

beforeEach(() => writeSession({ token: "tok-1", name: "Ravi" }));
afterEach(() => window.localStorage.clear());

describe.each([
  ["withActionError", withActionError],
  ["withPayrollError", withPayrollError],
])("%s", (_name, wrap) => {
  const build = (m: string) => ({ message: m });

  it("a 403 with the BE sentence becomes the message; no redirect, session kept", () => {
    expect(wrap(api(403, { message: SENTENCE }), live, build)).toEqual({ message: SENTENCE });
    expect(readSession()?.token).toBe("tok-1");
  });

  it.each([
    ["the generic 403", api(403, { message: "Forbidden resource" })],
    ["the guard's missing permission", api(403, { message: "Insufficient permissions" })],
    [
      "the guard's missing company",
      api(403, { message: "Name the company with the X-Company-Id header" }),
    ],
    ["a 403 with no body", api(403, undefined)],
    ["a 401", api(401, { message: SENTENCE }, "UNAUTHORIZED")],
  ])("%s signs out and redirects to /login", (_why, error) => {
    expect(redirectTarget(() => wrap(error, live, build))).toBe("/login");
    expect(readSession()).toBeNull();
  });

  it("a 403 with a mapped error_code keeps the FE copy and the session", () => {
    const error = api(403, { message: "developer text" }, "OWNER_PROTECTED");
    const out = wrap(error, live, build);
    expect(out.message).not.toBe("developer text");
    expect(out.message).toMatch(/owner/i);
    expect(readSession()?.token).toBe("tok-1");
  });

  it("a 5xx keeps the shared copy and never shows the body", () => {
    const out = wrap(api(500, { message: "stack trace" }, "INTERNAL_SERVER_ERROR"), live, build);
    expect(out.message).not.toBe("stack trace");
    expect(out.message).not.toBe("");
    expect(readSession()?.token).toBe("tok-1");
  });
});

describe("adminPayrollAction: a pay-authority 403 end to end", () => {
  beforeAll(() => useApiBase());
  afterAll(() => clearApiBase());
  beforeEach(() => installFetchMock());
  afterEach(() => restoreFetchMock());

  const OWNER = {
    id: "u-owner",
    role: "company_admin",
    name: "Ravi",
    platformAdmin: false,
    email: null,
    countryCode: "+91",
    phoneNumber: "9900000001",
    employeeCode: null,
    status: "active",
    isOwner: true,
  };
  const args = (fields: Record<string, string>) =>
    ({
      request: new Request("https://api.test.example/admin/company/payroll", {
        method: "POST",
        body: new URLSearchParams(fields),
      }),
      params: {},
      context: {},
    }) as unknown as ActionFunctionArgs;
  const respondWith = (status: number, body: unknown) =>
    setRespond((url) =>
      new URL(url).pathname.endsWith("/users/me")
        ? jsonResponse(OWNER)
        : jsonResponse(body as Record<string, unknown>, status),
    );
  const save = () =>
    adminPayrollAction(args({ intent: "pf-exclusion-save", userId: "u-a", excluded: "true" }));

  it("shows the sentence on the submitting panel and keeps the session", async () => {
    respondWith(403, { error_code: "FORBIDDEN", message: SENTENCE });
    expect(await save()).toEqual({ kind: "pf-exclusion-save", state: "error", message: SENTENCE });
    expect(readSession()?.token).toBe("tok-1");
  });

  it("the generic 403 redirects to /login and clears the session", async () => {
    respondWith(403, { error_code: "FORBIDDEN", message: "Forbidden resource" });
    let thrown: unknown;
    try {
      await save();
    } catch (e) {
      thrown = e;
    }
    expect((thrown as Response).headers.get("Location")).toBe("/login");
    expect(readSession()).toBeNull();
  });

  it("a 401 redirects to /login", async () => {
    respondWith(401, { error_code: "UNAUTHORIZED", message: "Unauthorized" });
    let thrown: unknown;
    try {
      await save();
    } catch (e) {
      thrown = e;
    }
    expect((thrown as Response).headers.get("Location")).toBe("/login");
  });

  it("a 5xx shows the shared server copy, session kept", async () => {
    respondWith(500, { error_code: "INTERNAL_SERVER_ERROR", message: "boom" });
    const result = (await save()) as { state: string; message: string };
    expect(result.state).toBe("error");
    expect(result.message).not.toBe("boom");
    expect(readSession()?.token).toBe("tok-1");
  });
});
