import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { adminCompanyLoader, ownerRange } from "./adminCompanyLoader";
import { istEndOfLastMonth, istFirstOfMonth, istShifted, istToday } from "./format";
import { clearSession, SESSION_KEY, writeSession } from "../../services/session";
import {
  clearApiBase,
  installFetchMock,
  jsonResponse,
  restoreFetchMock,
  setRespond,
  useApiBase,
} from "../../testing/fetchMock";

// The Overview loader's period resolution and access boundaries: every
// preset builds an IST window, a truncated custom range falls back to 7 days,
// only owners pass, and a dead session redirects to login.

beforeAll(() => useApiBase());
afterAll(() => clearApiBase());

let role: "owner" | "member" = "owner";

beforeEach(() => {
  role = "owner";
  installFetchMock();
  setRespond(respondDefault);
  writeSession({ token: "tok-1", name: "Ravi" });
});

afterEach(() => {
  restoreFetchMock();
  clearSession();
  window.localStorage.clear();
});

function respondDefault(url: string): Response {
  if (url.endsWith("/users/me")) {
    return jsonResponse(
      role === "owner"
        ? { id: "u-own", role: "company_admin", name: "Ravi", platformAdmin: false }
        : { id: "u-emp", role: "employee", name: "Priya", platformAdmin: false },
    );
  }
  if (url.includes("/job-reports/owner")) {
    return jsonResponse({
      range: { from: "2026-11-08", to: "2026-11-14" },
      headline: {
        employeeCreated: 0,
        employeeApproved: 0,
        employeeAutoApproved: 0,
        ownerCreated: 0,
      },
      pipeline: { pending: 0 },
      trend: { buckets: [], turnaroundEfficiency: null },
      workforce: { buckets: [] },
    });
  }
  if (url.includes("/attendance/trend")) return jsonResponse({ range: {}, days: [] });
  return jsonResponse({});
}

type LoaderArgs = Parameters<typeof adminCompanyLoader>[0];

function loaderArgs(path: string): LoaderArgs {
  return {
    request: new Request(`https://console.test${path}`),
    params: {},
  } as unknown as LoaderArgs;
}

describe("ownerRange", () => {
  const today = istToday();

  it("maps every preset to its IST window", () => {
    expect(ownerRange(new URL("https://x/admin/company?range=today"))).toEqual({
      from: today,
      to: today,
    });
    expect(ownerRange(new URL("https://x/admin/company?range=7"))).toEqual({
      from: istShifted(-6),
      to: today,
    });
    expect(ownerRange(new URL("https://x/admin/company?range=30"))).toEqual({
      from: istShifted(-29),
      to: today,
    });
    expect(ownerRange(new URL("https://x/admin/company?range=this-month"))).toEqual({
      from: istFirstOfMonth(),
      to: today,
    });
    expect(ownerRange(new URL("https://x/admin/company?range=last-month"))).toEqual({
      from: istFirstOfMonth(-1),
      to: istEndOfLastMonth(),
    });
  });

  it("uses a complete custom range and falls back to 7 days when either end is missing", () => {
    expect(
      ownerRange(new URL("https://x/admin/company?range=custom&from=2026-01-02&to=2026-01-09")),
    ).toEqual({ from: "2026-01-02", to: "2026-01-09" });
    expect(ownerRange(new URL("https://x/admin/company?range=custom&from=2026-01-02"))).toEqual({
      from: istShifted(-6),
      to: today,
    });
    expect(ownerRange(new URL("https://x/admin/company?range=unknown"))).toEqual({
      from: istShifted(-6),
      to: today,
    });
  });
});

describe("adminCompanyLoader", () => {
  it("returns the resolved range, subscription facts and settled slices", async () => {
    const data = await adminCompanyLoader(
      loaderArgs("/admin/company?range=custom&from=2026-01-02&to=2026-01-09"),
    );
    expect(data.state).toBe("ok");
    if (data.state === "ok") {
      expect(data.range).toEqual({ from: "2026-01-02", to: "2026-01-09" });
      expect(data.selfName).toBe("Ravi");
      expect(data.report.ok).toBe(true);
      expect(data.subscription.access).toBe("active");
    }
  });

  it("returns state failed on a dead identity read", async () => {
    setRespond((url) => (url.endsWith("/users/me") ? jsonResponse({}, 500) : respondDefault(url)));
    expect(await adminCompanyLoader(loaderArgs("/admin/company"))).toEqual({ state: "failed" });
  });

  it("clears the session and redirects on 401", async () => {
    setRespond((url) => (url.endsWith("/users/me") ? jsonResponse({}, 401) : respondDefault(url)));
    let thrown: unknown = null;
    try {
      await adminCompanyLoader(loaderArgs("/admin/company"));
    } catch (error) {
      thrown = error;
    }
    expect(thrown).toBeInstanceOf(Response);
    expect((thrown as Response).headers.get("Location")).toBe("/login");
    expect(window.localStorage.getItem(SESSION_KEY)).toBeNull();
  });

  it("refuses a member back to /admin with the refused address", async () => {
    role = "member";
    let thrown: unknown = null;
    try {
      await adminCompanyLoader(loaderArgs("/admin/company"));
    } catch (error) {
      thrown = error;
    }
    expect((thrown as Response).headers.get("Location")).toBe("/admin?denied=%2Fadmin%2Fcompany");
  });

  it("rethrows an aborted request", async () => {
    const controller = new AbortController();
    controller.abort();
    let thrown: unknown = null;
    try {
      await adminCompanyLoader({
        request: new Request("https://console.test/admin/company", { signal: controller.signal }),
        params: {},
      } as unknown as LoaderArgs);
    } catch (error) {
      thrown = error;
    }
    expect(thrown).not.toBeInstanceOf(Response);
    expect(thrown).not.toBeNull();
  });
});
