import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import type { LoaderFunctionArgs } from "react-router";
import {
  clearApiBase,
  installFetchMock,
  jsonResponse,
  restoreFetchMock,
  sentRequests,
  setRespond,
  useApiBase,
} from "../../../testing/fetchMock";
import { clearSession, readSession, writeSession } from "../../../services/session";
import { resetIdentityCacheForTests } from "../identityCache";
import { adminSettingsLoader } from "./settingsLoaders";

/**
 * The Settings loader's URL contract and degraded paths: only the active tab's
 * data is fetched, a component sheet adds only the searchable member page,
 * malformed search/page params are normalised, and a failing read leaves the
 * known tab strip reachable instead of blanking the page.
 */

function loaderAt(path: string, signal?: AbortSignal): LoaderFunctionArgs {
  return {
    request: new Request(`http://localhost${path}`, { signal }),
    params: {},
    context: {},
  } as unknown as LoaderFunctionArgs;
}

function owner(role = "company_admin"): Response {
  return jsonResponse({
    id: "u-own",
    name: "Ravi",
    email: "ravi@example.com",
    role,
    platformAdmin: false,
    countryCode: "+91",
    phoneNumber: "9876543210",
    employeeCode: "EMP-1",
    status: "active",
    tenant: { id: "t-1", companyName: "Acme", stateCode: "KA" },
  });
}

function settingsBody(): Record<string, unknown> {
  return {
    modules: [
      {
        key: "payslips",
        label: "Payslips",
        description: "desc",
        defaultEnabled: true,
        companyEnabled: true,
        overrideCount: 0,
      },
    ],
    managersWithReports: [],
  };
}

function membersBody(): Record<string, unknown> {
  return {
    rows: [
      {
        membershipId: "m-1",
        userId: "u-a",
        name: "Meena",
        employeeCode: "EMP-2",
        status: "active",
        overrides: {},
        effective: {},
      },
    ],
    total: 1,
    page: 1,
    pageSize: 20,
  };
}

function defaultResponder(url: string): Response {
  if (url.endsWith("/users/me")) return owner();
  if (url.endsWith("/app-modules/settings")) return jsonResponse(settingsBody());
  if (url.includes("/app-modules/members")) return jsonResponse(membersBody());
  if (url.endsWith("/business-types")) {
    return jsonResponse({ businessTypes: [{ code: "electrical", label: "Electrical" }] });
  }
  return jsonResponse({});
}

beforeAll(() => useApiBase());
afterAll(() => clearApiBase());
beforeEach(() => {
  installFetchMock();
  resetIdentityCacheForTests();
  writeSession({ token: "tok-1", name: "Ravi" });
  setRespond(defaultResponder);
});
afterEach(() => {
  restoreFetchMock();
  clearSession();
  window.localStorage.clear();
});

describe("adminSettingsLoader: the employee-app tab and sheet", () => {
  it("fetches settings, then the component's members with q/page/pageSize", async () => {
    setRespond((url) => {
      if (url.endsWith("/users/me")) return owner();
      if (url.endsWith("/app-modules/settings")) return jsonResponse(settingsBody());
      if (url.includes("/app-modules/members")) {
        return jsonResponse({
          ...membersBody(),
          rows: membersBody().rows,
          total: 35,
          page: 2,
          pageSize: 20,
        });
      }
      return jsonResponse({});
    });

    const data = await adminSettingsLoader(
      loaderAt("/admin/settings?tab=employee-app&component=payslips&q=meena&page=2"),
    );

    expect(data.state).toBe("ok");
    if (data.state !== "ok" || data.tab !== "employee-app") throw new Error("expected owner tab");
    expect(data.component).toBe("payslips");
    expect(data.search).toBe("meena");
    expect(data.page).toBe(2);
    expect(data.members?.total).toBe(35);
    expect(sentRequests().map((req) => req.url)).toEqual([
      "https://api.test.example/api/v1/users/me",
      "https://api.test.example/api/v1/app-modules/settings",
      "https://api.test.example/api/v1/app-modules/members?q=meena&page=2&pageSize=20",
    ]);
    expect(sentRequests().every((req) => req.headers.get("Authorization") === "Bearer tok-1")).toBe(
      true,
    );
  });

  it("slices an over-long search to 80 characters and normalises a bad page to 1", async () => {
    await adminSettingsLoader(
      loaderAt(`/admin/settings?tab=employee-app&component=payslips&q=${"x".repeat(120)}&page=0`),
    );

    const members = sentRequests().find((req) => req.url.includes("/app-modules/members"));
    const params = new URL(members?.url ?? "").searchParams;
    expect(params.get("q")).toHaveLength(80);
    expect(params.get("page")).toBe("1");
    expect(params.get("pageSize")).toBe("20");

    restoreFetchMock();
    installFetchMock();
    resetIdentityCacheForTests();
    setRespond(defaultResponder);
    const fractional = await adminSettingsLoader(
      loaderAt("/admin/settings?tab=employee-app&component=payslips&page=2.9"),
    );
    expect(
      fractional.state === "ok" && fractional.tab === "employee-app" ? fractional.page : 0,
    ).toBe(2);
  });

  it("ignores an unknown component and never requests members without a valid one", async () => {
    const invalid = await adminSettingsLoader(
      loaderAt("/admin/settings?tab=employee-app&component=salary_slips&q=meena&page=3"),
    );
    expect(invalid.state === "ok" && invalid.tab === "employee-app" ? invalid.component : "x").toBe(
      null,
    );
    expect(sentRequests().some((req) => req.url.includes("/app-modules/members"))).toBe(false);

    restoreFetchMock();
    installFetchMock();
    resetIdentityCacheForTests();
    setRespond(defaultResponder);
    const none = await adminSettingsLoader(
      loaderAt("/admin/settings?tab=employee-app&q=meena&page=4"),
    );
    expect(none.state).toBe("ok");
    if (none.state !== "ok" || none.tab !== "employee-app") throw new Error("expected owner tab");
    expect(none.members).toBeNull();
    expect(none.component).toBeNull();
    expect(sentRequests().some((req) => req.url.includes("/app-modules/members"))).toBe(false);
  });
});

describe("adminSettingsLoader: profile tab and catalog degradation", () => {
  it("degrades a failed business-type read to a failed slice without failing the tab", async () => {
    setRespond((url) => {
      if (url.endsWith("/users/me")) return owner();
      if (url.endsWith("/business-types")) {
        return jsonResponse({ error_code: "INTERNAL" }, 500);
      }
      return jsonResponse({});
    });

    const data = await adminSettingsLoader(loaderAt("/admin/settings?tab=profile"));

    expect(data.state).toBe("ok");
    if (data.state !== "ok" || data.tab !== "profile") throw new Error("expected profile");
    expect(data.businessTypes).toEqual({ ok: false });
    expect(data.profile.company?.name).toBe("Acme");
  });

  it("does not call the business-type catalog for a member's profile", async () => {
    setRespond((url) => (url.endsWith("/users/me") ? owner("employee") : jsonResponse({})));

    const data = await adminSettingsLoader(loaderAt("/admin/settings"));

    expect(data.state === "ok" ? data.tab : null).toBe("profile");
    expect(sentRequests().some((req) => req.url.endsWith("/business-types"))).toBe(false);
    expect(sentRequests().some((req) => req.url.includes("/app-modules/settings"))).toBe(false);
  });
});

describe("adminSettingsLoader: failure, 401 and abort", () => {
  it("keeps the known tab strip on a 500 or 404 and labels the reason", async () => {
    setRespond((url) =>
      url.endsWith("/users/me") ? owner() : jsonResponse({ error_code: "INTERNAL" }, 500),
    );
    const offline = await adminSettingsLoader(loaderAt("/admin/settings?tab=employee-app"));
    expect(offline).toEqual({
      state: "failed",
      reason: "offline",
      tabs: [
        { value: "employee-app", label: "Employee app" },
        { value: "profile", label: "Profile" },
      ],
      tab: "employee-app",
    });

    restoreFetchMock();
    installFetchMock();
    resetIdentityCacheForTests();
    setRespond((url) =>
      url.endsWith("/users/me") ? owner() : jsonResponse({ error_code: "RESOURCE_NOT_FOUND" }, 404),
    );
    const missing = await adminSettingsLoader(loaderAt("/admin/settings?tab=employee-app"));
    expect(missing).toMatchObject({
      state: "failed",
      reason: "unavailable",
      tab: "employee-app",
    });
  });

  it("returns failed with known tabs when the component member read fails", async () => {
    setRespond((url) => {
      if (url.endsWith("/users/me")) return owner();
      if (url.endsWith("/app-modules/settings")) return jsonResponse(settingsBody());
      return jsonResponse({ error_code: "INTERNAL" }, 500);
    });

    const data = await adminSettingsLoader(
      loaderAt("/admin/settings?tab=employee-app&component=payslips"),
    );

    expect(data).toMatchObject({
      state: "failed",
      reason: "offline",
      tab: "employee-app",
    });
  });

  it("clears the session and redirects to /login on a 401 from /users/me", async () => {
    setRespond(() => jsonResponse({ error_code: "UNAUTHORIZED" }, 401));

    let thrown: unknown = null;
    try {
      await adminSettingsLoader(loaderAt("/admin/settings"));
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(Response);
    expect((thrown as Response).headers.get("Location")).toBe("/login");
    expect(readSession()).toBeNull();
  });

  it("rethrows an aborted navigation instead of showing the offline card", async () => {
    const controller = new AbortController();
    controller.abort();

    let thrown: unknown = null;
    try {
      await adminSettingsLoader(loaderAt("/admin/settings", controller.signal));
    } catch (error) {
      thrown = error;
    }

    expect(thrown).not.toBeNull();
    expect((thrown as Error).name).toBe("AbortError");
    expect(sentRequests()).toHaveLength(0);
  });
});
