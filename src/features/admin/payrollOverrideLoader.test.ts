import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import type { LoaderFunctionArgs } from "react-router";
import { payrollOverrideLoader } from "./payrollLoaders";
import { readSession, writeSession } from "../../services/session";
import type { RunOverrideRowView } from "./payrollRunApi";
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

const MEMBER = { ...OWNER, id: "u-member", role: "employee", isOwner: false };

const loaderArgs = (url: string) =>
  ({
    request: new Request(`https://api.test.example${url}`),
    params: {},
    context: {},
  }) as unknown as LoaderFunctionArgs;

function responder(
  me: () => Response = () => jsonResponse(OWNER),
  route?: (pathname: string, url: string) => Response | undefined,
) {
  return (url: string): Response => {
    const pathname = new URL(url).pathname;
    if (pathname.endsWith("/users/me")) return me();
    const custom = route?.(pathname, url);
    if (custom !== undefined) return custom;
    return jsonResponse([]);
  };
}

const OVERRIDES_OK = () => jsonResponse({ month: "2026-11", overrides: [] });
const SERVER_FAIL = () => jsonResponse({ error_code: "INTERNAL_ERROR" }, 500);
const UNAUTHORIZED = () => jsonResponse({ error_code: "UNAUTHORIZED" }, 401);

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

describe("payrollOverrideLoader", () => {
  it.each([
    "month=2026-13&userId=u-a&field=tds",
    "month=2026-11&userId=&field=tds",
    "month=2026-11&userId=u-a&field=basic",
    "month=2026-11&userId=u-a",
  ])("refuses a malformed lookup (%s) before reading the session or the wire", async (query) => {
    setRespond(responder());
    const result = await payrollOverrideLoader(loaderArgs(`/override?${query}`));

    expect(result).toEqual({ state: "error" });
    expect(sentRequests()).toHaveLength(0);
  });

  it("asks for the named month, employee and field and returns the first stored override", async () => {
    const row: RunOverrideRowView = {
      userId: "u-a",
      employeeName: "Asha V",
      employeeCode: "E-u-a",
      field: "tds",
      amount: "2000.00",
      updatedAt: "2026-11-20T00:00:00Z",
    };
    setRespond(
      responder(
        () => jsonResponse(OWNER),
        (pathname, url) => {
          if (!pathname.endsWith("/payroll/run-overrides")) return undefined;
          const params = new URL(url).searchParams;
          expect(params.get("month")).toBe("2026-11");
          expect(params.get("userId")).toBe("u-a");
          expect(params.get("field")).toBe("tds");
          return jsonResponse({ month: "2026-11", overrides: [row] });
        },
      ),
    );
    const result = await payrollOverrideLoader(
      loaderArgs("/override?month=2026-11&userId=u-a&field=tds"),
    );

    expect(result).toEqual({ state: "ok", override: row });
  });

  it("reports an absent override as a normal empty answer", async () => {
    setRespond(
      responder(
        () => jsonResponse(OWNER),
        (pathname) => (pathname.endsWith("/payroll/run-overrides") ? OVERRIDES_OK() : undefined),
      ),
    );
    const result = await payrollOverrideLoader(
      loaderArgs("/override?month=2026-11&userId=u-a&field=pf_employee"),
    );

    expect(result).toEqual({ state: "ok", override: null });
  });

  it("turns a failed read into its own error state, not a thrown page", async () => {
    setRespond(
      responder(
        () => jsonResponse(OWNER),
        (pathname) => (pathname.endsWith("/payroll/run-overrides") ? SERVER_FAIL() : undefined),
      ),
    );
    const result = await payrollOverrideLoader(
      loaderArgs("/override?month=2026-11&userId=u-a&field=esi_employee"),
    );

    expect(result).toEqual({ state: "error" });
  });

  it("clears the session and redirects to login on a 401", async () => {
    setRespond(responder(UNAUTHORIZED));

    const response = await thrownResponse(
      payrollOverrideLoader(loaderArgs("/override?month=2026-11&userId=u-a&field=tds")),
    );

    expect(response.headers.get("Location")).toBe("/login");
    expect(readSession()).toBeNull();
  });

  it("refuses a non-owner by sending them home with the denied path", async () => {
    setRespond(responder(() => jsonResponse(MEMBER)));

    const response = await thrownResponse(
      payrollOverrideLoader(loaderArgs("/override?month=2026-11&userId=u-a&field=tds")),
    );

    expect(response.headers.get("Location")).toBe("/admin?denied=%2Foverride");
    expect(sentRequests().some((r) => r.url.includes("/run-overrides"))).toBe(false);
  });
});
