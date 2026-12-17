import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import type { LoaderFunctionArgs } from "react-router";
import { adminPayrollLoader } from "./payrollLoaders";
import { istFirstOfMonth } from "./format";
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

// The payroll loaders settle each section independently: a failed read is a
// quiet `ok: false` on that card, never a blank page, while session loss still
// clears the token and redirects to login. The resource route forwards only
// the touched employment keys, turning an emptied field into the BE's null
// clear verb, and gates the whole resource on the owner role.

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

const loaderArgs = (url: string, signal?: AbortSignal) =>
  ({
    request: new Request(`https://api.test.example${url}`, { signal }),
    params: {},
    context: {},
  }) as unknown as LoaderFunctionArgs;

type Route = (pathname: string, url: string) => Response | undefined;

function responder(me: () => Response = () => jsonResponse(OWNER), route?: Route) {
  return (url: string): Response => {
    const pathname = new URL(url).pathname;
    if (pathname.endsWith("/users/me")) return me();
    const custom = route?.(pathname, url);
    if (custom !== undefined) return custom;
    if (pathname.endsWith("/payroll/components")) return jsonResponse([]);
    if (pathname.endsWith("/payroll/settings")) {
      return jsonResponse({
        divisorConvention: "fixed-26",
        firstSalaryMonth: "2026-10",
        updatedAt: null,
      });
    }
    return jsonResponse([]);
  };
}

function deductionRoutes(overrides: () => Response, month: () => Response): Route {
  return (pathname) => {
    if (pathname.endsWith("/payroll/months/current")) return month();
    if (pathname.endsWith("/payroll/run-overrides")) return overrides();
    if (pathname.endsWith("/payroll/pf-exclusions")) {
      return jsonResponse({
        membershipIds: [],
        configuredMembershipIds: [],
        missingPfAccountMembershipIds: [],
        missingUanMembershipIds: [],
        missingBothMembershipIds: [],
      });
    }
    if (pathname.endsWith("/payroll/esi-config")) return jsonResponse({ rows: [], defaults: {} });
    if (pathname.endsWith("/payroll/esi-exclusions")) {
      return jsonResponse({
        membershipIds: [],
        configuredMembershipIds: [],
        missingEsiNumberMembershipIds: [],
      });
    }
    if (pathname.endsWith("/payroll/deduction-heads") || pathname.endsWith("/payroll/pf-config")) {
      return jsonResponse([]);
    }
    return undefined;
  };
}

const MEMBER_ROW = {
  userId: "u-a",
  name: "Asha V",
  status: "active",
  role: "employee",
};

const MONTH_OK = () => jsonResponse({ month: "2026-11", runnableMonth: "2026-11", locked: false });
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

describe("adminPayrollLoader: tab data settles independently", () => {
  it("returns the extras tab with the caller's real ownership", async () => {
    setRespond(
      responder(
        () => jsonResponse(OWNER),
        (pathname) => {
          if (pathname.endsWith("/payroll/months/current")) return MONTH_OK();
          if (pathname.endsWith("/payroll/off-cycle-lines")) return jsonResponse([]);
          return undefined;
        },
      ),
    );

    const data = await adminPayrollLoader(loaderArgs("/admin/company/payroll?tab=extras"));

    expect(data.state).toBe("ok");
    if (data.state !== "ok") throw new Error("expected ok");
    expect(data.tab).toBe("extras");
    expect(data.isOwner).toBe(true);
  });

  it("returns a failed tab (not ok) when the extras month read fails", async () => {
    setRespond(
      responder(
        () => jsonResponse(OWNER),
        (pathname) => (pathname.endsWith("/payroll/months/current") ? SERVER_FAIL() : undefined),
      ),
    );

    const data = await adminPayrollLoader(loaderArgs("/admin/company/payroll?tab=extras"));

    expect(data).toEqual({ state: "failed", tab: "extras" });
  });

  it("degrades a failed structures read to a quiet failed slice", async () => {
    setRespond(
      responder(
        () => jsonResponse(OWNER),
        (pathname) => {
          if (pathname.endsWith("/members")) return jsonResponse([MEMBER_ROW]);
          if (/\/members\/[^/]+\/salary-structures$/.test(pathname)) return SERVER_FAIL();
          return undefined;
        },
      ),
    );

    const data = await adminPayrollLoader(
      loaderArgs("/admin/company/payroll?tab=structures&employee=u-a"),
    );

    if (data.state !== "ok" || data.tab !== "structures") throw new Error("expected structures");
    expect(data.structures).toEqual({ ok: false });
  });

  it("reads a 404 structure as an empty structure, not a failure", async () => {
    setRespond(
      responder(
        () => jsonResponse(OWNER),
        (pathname) => {
          if (pathname.endsWith("/members")) return jsonResponse([MEMBER_ROW]);
          if (/\/members\/[^/]+\/salary-structures$/.test(pathname)) {
            return jsonResponse({ error_code: "RESOURCE_NOT_FOUND" }, 404);
          }
          return undefined;
        },
      ),
    );

    const data = await adminPayrollLoader(
      loaderArgs("/admin/company/payroll?tab=structures&employee=u-a"),
    );

    if (data.state !== "ok" || data.tab !== "structures") throw new Error("expected structures");
    expect(data.structures).toEqual({ ok: true, data: [] });
  });

  it("disallows deduction override writes when the month read dies and drops the override list", async () => {
    setRespond(responder(() => jsonResponse(OWNER), deductionRoutes(OVERRIDES_OK, SERVER_FAIL)));

    const data = await adminPayrollLoader(loaderArgs("/admin/company/payroll?tab=deductions"));

    if (data.state !== "ok" || data.tab !== "deductions") throw new Error("expected deductions");
    expect(data.overrideAllowed).toBe(false);
    expect(data.overrides).toEqual({ ok: false });
    expect(data.salaryMonth).toBe(istFirstOfMonth().slice(0, 7));
  });

  it("keeps the deductions tab when only the overrides read fails", async () => {
    setRespond(responder(() => jsonResponse(OWNER), deductionRoutes(SERVER_FAIL, MONTH_OK)));

    const data = await adminPayrollLoader(loaderArgs("/admin/company/payroll?tab=deductions"));

    if (data.state !== "ok" || data.tab !== "deductions") throw new Error("expected deductions");
    expect(data.overrideAllowed).toBe(true);
    expect(data.overrides).toEqual({ ok: false });
  });

  it("clears the session and redirects to login on a 401 access check", async () => {
    setRespond(responder(UNAUTHORIZED));

    const response = await thrownResponse(
      adminPayrollLoader(loaderArgs("/admin/company/payroll?tab=components")),
    );

    expect(response.headers.get("Location")).toBe("/login");
    expect(readSession()).toBeNull();
  });

  it("rethrows an aborted navigation so the router can drop it", async () => {
    const controller = new AbortController();
    controller.abort();
    setRespond(responder());

    let thrown: unknown;
    try {
      await adminPayrollLoader(
        loaderArgs("/admin/company/payroll?tab=components", controller.signal),
      );
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(DOMException);
    expect((thrown as DOMException).name).toBe("AbortError");
  });

  it("renders a failed tab when a non-auth access error throws", async () => {
    setRespond(responder(SERVER_FAIL));

    const data = await adminPayrollLoader(loaderArgs("/admin/company/payroll?tab=components"));

    expect(data).toEqual({ state: "failed", tab: "components" });
  });

  it("refuses a member on the payroll page without fetching any tab data", async () => {
    setRespond(responder(() => jsonResponse(MEMBER)));

    const response = await thrownResponse(
      adminPayrollLoader(loaderArgs("/admin/company/payroll?tab=components")),
    );

    expect(response.headers.get("Location")).toBe("/admin?denied=%2Fadmin%2Fcompany%2Fpayroll");
    expect(sentRequests().some((r) => r.url.includes("/payroll/components"))).toBe(false);
  });
});
