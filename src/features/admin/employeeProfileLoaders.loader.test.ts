import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import type { LoaderFunctionArgs } from "react-router";
import { employeeProfileLoader } from "./employeeProfileLoaders";
import { clearSession, readSession, writeSession } from "../../services/session";
import {
  clearApiBase,
  installFetchMock,
  jsonResponse,
  restoreFetchMock,
  sentRequests,
  setRespond,
  useApiBase,
} from "../../testing/fetchMock";

// The employee profile route loader's own branches: each tab fetches only
// its section and settles a failed slice quietly, an app-access tab reads the
// person's app settings, and a dead session signs the owner out.

const OWNER = {
  id: "u-own",
  role: "company_admin",
  name: "Ravi",
  platformAdmin: false,
  email: null,
  countryCode: "+91",
  phoneNumber: "9900000001",
  employeeCode: null,
  status: "active",
};

const MEMBER = {
  userId: "u-a",
  membershipId: "m-a",
  name: "Asha V",
  email: null,
  countryCode: "+91",
  phoneNumber: "9800000002",
  employeeCode: "EMP-002",
  role: "employee",
  status: "active",
  createdAt: "2026-01-01T00:00:00.000Z",
  avatarUrl: null,
  canCreateJobs: false,
  jobApprovalRequired: false,
  managerId: null,
  managerName: null,
  chain: [],
  headcount: 0,
  directReports: 0,
  skills: [],
  isOwner: false,
};

function args(url: string, userId = "u-a", signal?: AbortSignal): LoaderFunctionArgs {
  const request = new Request(url, { signal });
  return { request, params: { userId }, context: undefined } as unknown as LoaderFunctionArgs;
}

function serve(overrides: Record<string, () => Response> = {}): void {
  setRespond((url) => {
    const path = new URL(url).pathname;
    for (const [suffix, answer] of Object.entries(overrides)) {
      if (path.endsWith(suffix)) return answer();
    }
    if (path.endsWith("/users/me")) return jsonResponse(OWNER);
    if (path.endsWith("/members")) return jsonResponse([]);
    if (path.endsWith("/members/u-a")) return jsonResponse(MEMBER);
    return jsonResponse({}, 404);
  });
}

beforeAll(() => useApiBase());
afterAll(() => clearApiBase());
beforeEach(() => {
  installFetchMock();
  writeSession({ token: "tok-1", name: "Ravi" });
});
afterEach(() => {
  restoreFetchMock();
  clearSession();
  window.localStorage.clear();
});

describe("employeeProfileLoader: app-access tab", () => {
  it("reads only the person's app settings for that tab", async () => {
    const detail = {
      membershipId: "m-a",
      userId: "u-a",
      name: "Asha V",
      employeeCode: "EMP-002",
      role: "employee",
      status: "active",
      modules: [],
    };
    serve({ "/app-modules/members/u-a": () => jsonResponse(detail) });

    const result = await employeeProfileLoader(
      args("http://localhost/admin/company/employees/u-a?tab=app-access"),
    );

    expect(result).toMatchObject({
      state: "ok",
      tab: "app-access",
      selfUserId: "u-own",
      access: { ok: true, data: detail },
    });
    const paths = sentRequests().map((request) => new URL(request.url).pathname);
    expect(paths.some((path) => path.endsWith("/app-modules/members/u-a"))).toBe(true);
    expect(paths.some((path) => path.endsWith("/employment"))).toBe(false);
    expect(paths.some((path) => path.endsWith("/attendance/punches"))).toBe(false);
  });

  it("settles a failed app-access read without failing the page", async () => {
    serve({
      "/app-modules/members/u-a": () =>
        jsonResponse({ error_code: "INTERNAL_ERROR", message: "boom" }, 500),
    });
    const result = await employeeProfileLoader(
      args("http://localhost/admin/company/employees/u-a?tab=app-access"),
    );
    expect(result).toMatchObject({
      state: "ok",
      tab: "app-access",
      access: { ok: false },
      member: { userId: "u-a" },
    });
  });
});

describe("employeeProfileLoader: attendance slices", () => {
  it("treats an attendanceAccess:none roster row as not enrolled", async () => {
    serve({
      "/attendance/enrolments": () =>
        jsonResponse([
          {
            employeeId: "u-a",
            memberStatus: "active",
            attendanceEnabled: true,
            attendanceAccess: "none",
            attendanceStartDate: null,
            officeId: null,
            officeName: null,
          },
        ]),
      "/attendance/punches": () =>
        jsonResponse({
          employeeId: "u-a",
          from: "2026-12-01",
          to: "2026-12-31",
          today: "2026-12-20",
          punches: [],
        }),
    });

    const result = await employeeProfileLoader(
      args("http://localhost/admin/company/employees/u-a?tab=attendance"),
    );

    expect(result).toMatchObject({
      state: "ok",
      tab: "attendance",
      enrolment: { ok: true, data: null },
      office: { ok: true, data: null },
    });
    expect(sentRequests().some((r) => r.url.includes("/attendance/offices/"))).toBe(false);
    expect(sentRequests().some((r) => r.url.includes("/attendance/punches"))).toBe(false);
  });

  it("keeps an enrolled employee's row when the company attendance switch forces none", async () => {
    serve({
      "/attendance/enrolments": () =>
        jsonResponse([
          {
            employeeId: "u-a",
            memberStatus: "active",
            attendanceEnabled: false,
            attendanceAccess: "none",
            attendanceStartDate: null,
            officeId: "o-1",
            officeName: "Mumbai office",
          },
        ]),
      "/attendance/offices/o-1": () =>
        jsonResponse({
          id: "o-1",
          name: "Mumbai office",
          radiusM: 200,
          formattedAddress: null,
          rules: [],
        }),
      "/attendance/punches": () =>
        jsonResponse({
          employeeId: "u-a",
          from: "2026-12-01",
          to: "2026-12-31",
          today: "2026-12-20",
          punches: [],
        }),
    });

    const result = await employeeProfileLoader(
      args("http://localhost/admin/company/employees/u-a?tab=attendance"),
    );

    expect(result).toMatchObject({
      state: "ok",
      tab: "attendance",
      enrolment: {
        ok: true,
        data: { attendanceAccess: "none", officeId: "o-1", officeName: "Mumbai office" },
      },
      office: { ok: true, data: { id: "o-1" } },
    });
    expect(sentRequests().some((r) => r.url.includes("/attendance/offices/o-1"))).toBe(true);
  });

  it("a failed punches read blanks only the punches slice", async () => {
    serve({
      "/attendance/enrolments": () =>
        jsonResponse([
          {
            employeeId: "u-a",
            memberStatus: "active",
            attendanceEnabled: true,
            attendanceAccess: "active",
            attendanceStartDate: "2026-01-16",
            officeId: "o-1",
            officeName: "Mumbai office",
          },
        ]),
      "/attendance/offices/o-1": () =>
        jsonResponse({
          id: "o-1",
          name: "Mumbai office",
          radiusM: 200,
          formattedAddress: null,
          rules: [],
        }),
      "/attendance/punches": () =>
        jsonResponse({ error_code: "INTERNAL_ERROR", message: "boom" }, 500),
    });

    const result = await employeeProfileLoader(
      args("http://localhost/admin/company/employees/u-a?tab=attendance"),
    );

    expect(result).toMatchObject({
      state: "ok",
      tab: "attendance",
      punches: { ok: false },
      office: { ok: true },
      enrolment: { ok: true },
    });
    if (result.state === "ok" && result.tab === "attendance") {
      expect(result.month).toMatch(/^\d{4}-\d{2}$/);
      expect(result.enrolment.ok && result.enrolment.data?.officeId).toBe("o-1");
    }
  });
});

describe("employeeProfileLoader: session and aborts", () => {
  it("a dead session clears it and redirects to sign in", async () => {
    serve({
      "/users/me": () => jsonResponse({ error_code: "UNAUTHORIZED", message: "gone" }, 401),
    });
    let thrown: unknown = null;
    try {
      await employeeProfileLoader(args("http://localhost/admin/company/employees/u-a"));
    } catch (error) {
      thrown = error;
    }
    expect(thrown).toBeInstanceOf(Response);
    expect((thrown as Response).status).toBe(302);
    expect((thrown as Response).headers.get("Location")).toBe("/login");
    expect(readSession()).toBeNull();
  });
});
