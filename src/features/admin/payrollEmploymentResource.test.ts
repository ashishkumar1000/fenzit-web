import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { payrollEmploymentAction, payrollEmploymentLoader } from "./payrollLoaders";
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
import { employmentRow } from "../../testing/payrollPageKit";

// The employment resource route (the profile dialog's read and save): owner
// gated so PAN/DOB/bank never leak past the owner, forwards only the touched
// keys with an emptied field as JSON null, maps a stale id to not-found, and
// keeps the BE's plain-English 4xx refusal verbatim.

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

const MEMBER = { ...OWNER, id: "u-member", role: "employee", isOwner: false };

const loaderArgs = (url: string) =>
  ({
    request: new Request(`https://api.test.example${url}`),
    params: {},
    context: {},
  }) as unknown as LoaderFunctionArgs;

const actionArgs = (fields: Record<string, string>) =>
  ({
    request: new Request("https://api.test.example/admin/company/payroll", {
      method: "POST",
      body: new URLSearchParams(fields),
    }),
    params: {},
    context: {},
  }) as unknown as ActionFunctionArgs;

function responder(
  me: () => Response = () => jsonResponse(OWNER),
  employment: () => Response = () => jsonResponse(employmentRow("u-a")),
) {
  return (url: string): Response => {
    const pathname = new URL(url).pathname;
    if (pathname.endsWith("/users/me")) return me();
    if (pathname.endsWith("/employment")) return employment();
    return jsonResponse({});
  };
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
});

afterEach(() => {
  restoreFetchMock();
  window.localStorage.clear();
});

describe("payrollEmploymentLoader", () => {
  it("reads the named employee's employment row for the owner", async () => {
    setRespond(responder());

    const result = await payrollEmploymentLoader(loaderArgs("/employment?userId=u-a"));

    expect(result.state).toBe("ok");
    if (result.state !== "ok") throw new Error("expected ok");
    expect(result.employment.userId).toBe("u-a");
    const get = sentRequests().find((r) => r.method === "GET" && r.url.endsWith("/employment"));
    expect(get?.url).toContain("/api/v1/members/u-a/employment");
  });

  it("answers not-found for a missing userId or a 404 row", async () => {
    setRespond(responder(undefined, () => jsonResponse({ error_code: "RESOURCE_NOT_FOUND" }, 404)));

    expect(await payrollEmploymentLoader(loaderArgs("/employment"))).toEqual({
      state: "not-found",
    });
    expect(sentRequests().filter((r) => r.url.includes("/employment"))).toHaveLength(0);
    expect(await payrollEmploymentLoader(loaderArgs("/employment?userId=u-a"))).toEqual({
      state: "not-found",
    });
  });

  it("maps a server failure on the employment read to its failed state", async () => {
    setRespond(responder(undefined, () => jsonResponse({ error_code: "INTERNAL_ERROR" }, 500)));

    const result = await payrollEmploymentLoader(loaderArgs("/employment?userId=u-a"));

    expect(result).toEqual({ state: "failed" });
  });

  it("clears the session and redirects on a 401 employment read", async () => {
    setRespond(responder(() => jsonResponse({ error_code: "UNAUTHORIZED" }, 401)));

    const response = await thrownResponse(
      payrollEmploymentLoader(loaderArgs("/employment?userId=u-a")),
    );

    expect(response.headers.get("Location")).toBe("/login");
    expect(readSession()).toBeNull();
  });

  it("refuses a non-owner before reading any employment row", async () => {
    setRespond(responder(() => jsonResponse(MEMBER)));

    const response = await thrownResponse(
      payrollEmploymentLoader(loaderArgs("/employment?userId=u-a")),
    );

    expect(response.headers.get("Location")).toBe("/admin?denied=%2Femployment");
    expect(sentRequests().some((r) => r.url.endsWith("/employment"))).toBe(false);
  });
});

describe("payrollEmploymentAction", () => {
  it("forwards touched keys only, keeping employeeCode a string and clearing empties to null", async () => {
    setRespond(responder());

    const result = await payrollEmploymentAction(
      actionArgs({
        userId: "u-a",
        employeeCode: "  E-1  ",
        designation: " ",
        pan: " ABCPE1234F ",
      }),
    );

    expect(result.state).toBe("done");
    const patch = sentRequests().find((r) => r.method === "PATCH");
    expect(patch?.url?.endsWith("/api/v1/members/u-a/employment")).toBe(true);
    expect(patch?.headers.get("Authorization")).toBe("Bearer tok-1");
    expect(patch?.body).toEqual({ employeeCode: "E-1", designation: null, pan: "ABCPE1234F" });
  });

  it("turns a wholly emptied non-code field into a null clear and returns the saved row", async () => {
    setRespond(responder());

    const result = await payrollEmploymentAction(actionArgs({ userId: "u-a", exitDate: "   " }));

    expect(result.state).toBe("done");
    expect(sentRequests().find((r) => r.method === "PATCH")?.body).toEqual({ exitDate: null });
  });

  it("refuses an empty save before any request", async () => {
    setRespond(responder());

    const result = await payrollEmploymentAction(actionArgs({ userId: "u-a" }));

    expect(result).toEqual({
      state: "error",
      message: "Nothing changed yet — edit a field to save.",
    });
    expect(sentRequests()).toHaveLength(0);
  });

  it("returns not-found for a missing userId and a 404 save", async () => {
    setRespond(responder(undefined, () => jsonResponse({ error_code: "RESOURCE_NOT_FOUND" }, 404)));

    expect(await payrollEmploymentAction(actionArgs({ designation: "X" }))).toEqual({
      state: "not-found",
    });
    expect(await payrollEmploymentAction(actionArgs({ userId: "u-a", designation: "X" }))).toEqual({
      state: "not-found",
    });
  });

  it("shows the BE's plain-English 422 refusal verbatim", async () => {
    setRespond(
      responder(
        undefined,
        () =>
          jsonResponse(
            { error_code: "VALIDATION_ERROR", message: "The employee code is already in use." },
            422,
          ) as Response,
      ),
    );

    const result = await payrollEmploymentAction(
      actionArgs({ userId: "u-a", employeeCode: "E-2" }),
    );

    expect(result).toEqual({ state: "error", message: "The employee code is already in use." });
  });

  it("maps a 4xx body without a sentence through the shared code copy", async () => {
    setRespond(responder(undefined, () => jsonResponse({ error_code: "VALIDATION_ERROR" }, 422)));

    const result = await payrollEmploymentAction(
      actionArgs({ userId: "u-a", designation: "Technician" }),
    );

    expect(result).toEqual({
      state: "error",
      message: "Please correct the highlighted details and try again.",
    });
  });

  it("treats a bare 403 as a dead session and sends the person to login", async () => {
    setRespond(
      responder(undefined, () =>
        jsonResponse({ error_code: "FORBIDDEN", message: "Forbidden resource" }, 403),
      ),
    );

    const response = await thrownResponse(
      payrollEmploymentAction(actionArgs({ userId: "u-a", designation: "Technician" })),
    );

    expect(response.headers.get("Location")).toBe("/login");
    expect(readSession()).toBeNull();
  });

  it("clears the session and redirects on a 401 save", async () => {
    setRespond(responder(() => jsonResponse({ error_code: "UNAUTHORIZED" }, 401)));

    const response = await thrownResponse(
      payrollEmploymentAction(actionArgs({ userId: "u-a", designation: "X" })),
    );

    expect(response.headers.get("Location")).toBe("/login");
    expect(readSession()).toBeNull();
  });
});
