import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { adminEmployeesLoader, adminJobsLoader } from "./adminBrowseLoaders";
import { istEndOfLastMonth, istFirstOfMonth } from "./format";
import { clearSession, SESSION_KEY, writeSession } from "../../services/session";
import {
  clearApiBase,
  installFetchMock,
  jsonResponse,
  restoreFetchMock,
  sentRequests,
  setRespond,
  useApiBase,
} from "../../testing/fetchMock";

// Remaining browse-loader boundaries: the member's last-month report window
// and the employees loader's dead-session redirect (no partial page).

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
      role === "member"
        ? { id: "u-emp", role: "employee", name: "Priya", platformAdmin: false }
        : { id: "u-own", role: "company_admin", name: "Ravi", platformAdmin: false },
    );
  }
  if (url.includes("/job-reports/employee")) {
    return jsonResponse({ range: { from: "2026-10-01", to: "2026-10-31" } });
  }
  if (url.includes("/jobs?scope=")) {
    return jsonResponse({ data: [], nextCursor: null, hasMore: false });
  }
  if (url.includes("/approval-queue/mine")) {
    return jsonResponse({ data: [], nextCursor: null, hasMore: false });
  }
  if (url.includes("/members/page")) {
    return jsonResponse({
      data: [],
      total: 0,
      page: 1,
      pageSize: 10,
      pages: 1,
      stats: {
        total: 0,
        active: 0,
        invited: 0,
        deactivated: 0,
        byRole: { all: 0, company_admin: 0, employee: 0, viewer: 0 },
        withJobSettings: { off: 0, create_only: 0, approval: 0 },
      },
    });
  }
  if (url.endsWith("/members")) return jsonResponse([]);
  if (url.includes("/jobs/page")) {
    return jsonResponse({
      data: [],
      total: 0,
      page: 1,
      pageSize: 1,
      pages: 0,
      stats: {
        total: 0,
        scheduled: 0,
        inProgress: 0,
        pendingApproval: 0,
        completed: 0,
        cancelled: 0,
        rejected: 0,
        completed30d: 0,
      },
    });
  }
  if (url.includes("/country-codes")) return jsonResponse([]);
  throw new TypeError(`offline in tests: ${url}`);
}

type LoaderArgs = Parameters<typeof adminJobsLoader>[0];

function args(path: string): LoaderArgs {
  return {
    request: new Request(`https://console.test${path}`),
    params: {},
  } as unknown as LoaderArgs;
}

type EmployeeArgs = Parameters<typeof adminEmployeesLoader>[0];

function employeeArgs(path: string): EmployeeArgs {
  return {
    request: new Request(`https://console.test${path}`),
    params: {},
  } as unknown as EmployeeArgs;
}

describe("adminJobsLoader: the member's last-month report window", () => {
  it("uses the whole previous IST month, first day to last day", async () => {
    role = "member";
    writeSession({ token: "tok-1", name: "Priya" });
    const data = await adminJobsLoader(args("/admin/company/jobs?tab=report&range=last-month"));
    expect(data.state).toBe("ok");
    if (data.state === "ok" && data.tab === "report" && data.role === "member") {
      expect(data.reportPreset).toBe("last-month");
    }
    const call = sentRequests().find((r) => r.url.includes("/job-reports/employee"));
    const query = new URL(call?.url ?? "").searchParams;
    expect(query.get("from")).toBe(istFirstOfMonth(-1));
    expect(query.get("to")).toBe(istEndOfLastMonth());
  });
});

describe("adminJobsLoader: non-owner approval access", () => {
  it("refuses a staff account from the jobs/approval page with the refused address", async () => {
    setRespond((url) => {
      if (url.endsWith("/users/me")) {
        return jsonResponse({
          id: "u-staff",
          role: null,
          name: "Ravi Staff",
          platformAdmin: true,
        });
      }
      return respondDefault(url);
    });
    let thrown: unknown = null;
    try {
      await adminJobsLoader(args("/admin/company/jobs?tab=approval"));
    } catch (error) {
      thrown = error;
    }
    expect(thrown).toBeInstanceOf(Response);
    expect((thrown as Response).headers.get("Location")).toBe(
      "/admin?denied=%2Fadmin%2Fcompany%2Fjobs",
    );
    expect(sentRequests().some((r) => r.url.includes("/approval-queue"))).toBe(false);
    expect(sentRequests().some((r) => r.url.includes("/job-reports/owner"))).toBe(false);
  });

  it("a member's ?edit= deep link stays on their jobs tab and never calls owner edit/picker reads", async () => {
    role = "member";
    writeSession({ token: "tok-1", name: "Priya" });
    const data = await adminJobsLoader(args("/admin/company/jobs?edit=j1"));
    expect(data.state).toBe("ok");
    if (data.state === "ok") {
      expect(data.role).toBe("member");
      expect(data.tab).toBe("jobs");
    }
    const urls = sentRequests().map((r) => r.url);
    expect(urls.some((url) => url.includes("/jobs/j1"))).toBe(false);
    expect(urls.some((url) => url.includes("/skills"))).toBe(false);
    expect(urls.some((url) => url.includes("/customers"))).toBe(false);
    expect(urls.some((url) => url.includes("/approval-queue") && !url.includes("/mine"))).toBe(
      false,
    );
  });
});

describe("adminEmployeesLoader: canonical page and session loss", () => {
  it("redirects an out-of-range page to the backend's clamped page, keeping the other filters", async () => {
    setRespond((url) => {
      if (url.includes("/members/page")) {
        return jsonResponse({
          data: [],
          total: 0,
          page: 1,
          pageSize: 25,
          pages: 1,
          stats: {
            total: 0,
            active: 0,
            invited: 0,
            deactivated: 0,
            byRole: { all: 0, company_admin: 0, employee: 0, viewer: 0 },
            withJobSettings: { off: 0, create_only: 0, approval: 0 },
          },
        });
      }
      return respondDefault(url);
    });
    let thrown: unknown = null;
    try {
      await adminEmployeesLoader(
        employeeArgs("/admin/company/employees?q=asha&status=active&page=99&pageSize=25"),
      );
    } catch (error) {
      thrown = error;
    }
    expect(thrown).toBeInstanceOf(Response);
    expect((thrown as Response).status).toBe(302);
    expect((thrown as Response).headers.get("Location")).toBe(
      "/admin/company/employees?q=asha&status=active&pageSize=25",
    );
  });

  it("does not redirect when a backend sends the page as a numeric string", async () => {
    setRespond((url) => {
      if (url.includes("/members/page")) {
        return jsonResponse({
          data: [],
          total: 0,
          page: "1",
          pageSize: 10,
          pages: 1,
          stats: {
            total: 0,
            active: 0,
            invited: 0,
            deactivated: 0,
            byRole: { all: 0, company_admin: 0, employee: 0, viewer: 0 },
            withJobSettings: { off: 0, create_only: 0, approval: 0 },
          },
        });
      }
      return respondDefault(url);
    });
    const result = await adminEmployeesLoader(args("/admin/company/employees"));
    expect(result).toMatchObject({ state: "ok", result: { page: "1" } });
  });

  it("clears the session and redirects to login on a 401", async () => {
    setRespond((url) => (url.endsWith("/users/me") ? jsonResponse({}, 401) : respondDefault(url)));
    let thrown: unknown = null;
    try {
      await adminEmployeesLoader(args("/admin/company/employees"));
    } catch (error) {
      thrown = error;
    }
    expect(thrown).toBeInstanceOf(Response);
    expect((thrown as Response).headers.get("Location")).toBe("/login");
    expect(window.localStorage.getItem(SESSION_KEY)).toBeNull();
  });

  it("settles a failed page read as state failed, not a blank screen", async () => {
    setRespond((url) =>
      url.includes("/members/page") ? jsonResponse({}, 500) : respondDefault(url),
    );
    expect(await adminEmployeesLoader(args("/admin/company/employees"))).toEqual({
      state: "failed",
    });
  });
});
