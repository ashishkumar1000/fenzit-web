import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { ApiError } from "../../../services/api";
import {
  clearApiBase,
  installFetchMock,
  jsonResponse,
  restoreFetchMock,
  sentRequests,
  setRespond,
  useApiBase,
} from "../../../testing/fetchMock";
import {
  APP_MODULE_KEYS,
  fetchAppModuleMember,
  fetchAppModuleMembers,
  fetchAppModuleSettings,
  isAppModuleKey,
  saveCompanyModule,
  saveMemberModule,
} from "./settingsApi";

/**
 * Wire contracts for the employee-app settings API. The query builder must
 * leave out empty searches and pages, the two save calls must send the exact
 * JSON body (including an explicit null to clear a person's override), and
 * every call must carry the bearer token and forward the abort signal.
 */

beforeAll(() => useApiBase());
afterAll(() => clearApiBase());
beforeEach(() => installFetchMock());
afterEach(() => restoreFetchMock());

describe("isAppModuleKey", () => {
  it("accepts exactly the seven fixed component keys and refuses anything else", () => {
    expect(APP_MODULE_KEYS).toEqual([
      "apply_leave",
      "shift_location_policy",
      "my_month",
      "leave_history",
      "payslips",
      "your_team",
      "create_jobs",
    ]);
    for (const key of APP_MODULE_KEYS) expect(isAppModuleKey(key)).toBe(true);
    for (const bad of ["", "payslips ", "Payslips", "salary_slips"]) {
      expect(isAppModuleKey(bad)).toBe(false);
    }
  });
});

describe("employee-app reads", () => {
  it("fetches the settings with the bearer token and no body", async () => {
    setRespond(() => jsonResponse({ modules: [], managersWithReports: [] }));

    await fetchAppModuleSettings("tok-settings");

    expect(sentRequests()).toHaveLength(1);
    const [request] = sentRequests();
    expect(request.method).toBe("GET");
    expect(request.url).toBe("https://api.test.example/api/v1/app-modules/settings");
    expect(request.headers.get("Authorization")).toBe("Bearer tok-settings");
    expect(request.body).toBeUndefined();
  });

  it("builds the members query only from the present, non-empty values", async () => {
    setRespond(() => jsonResponse({ rows: [], total: 0, page: 1, pageSize: 20 }));

    await fetchAppModuleMembers("tok-settings", {
      q: "meena",
      page: 2,
      pageSize: 20,
    });
    expect(sentRequests()[0]?.url).toBe(
      "https://api.test.example/api/v1/app-modules/members?q=meena&page=2&pageSize=20",
    );

    restoreFetchMock();
    installFetchMock();
    setRespond(() => jsonResponse({ rows: [], total: 0, page: 1, pageSize: 20 }));
    await fetchAppModuleMembers("tok-settings", { q: "", page: 1 });
    expect(sentRequests()[0]?.url).toBe(
      "https://api.test.example/api/v1/app-modules/members?page=1",
    );

    restoreFetchMock();
    installFetchMock();
    setRespond(() => jsonResponse({ rows: [], total: 0, page: 1, pageSize: 20 }));
    await fetchAppModuleMembers("tok-settings", {});
    expect(sentRequests()[0]?.url).toBe("https://api.test.example/api/v1/app-modules/members");
  });

  it("encodes the user id in the member detail path", async () => {
    setRespond(() => jsonResponse({ membershipId: "m-1" }));

    await fetchAppModuleMember("tok-settings", "u/a b");

    expect(sentRequests()[0]?.url).toBe(
      "https://api.test.example/api/v1/app-modules/members/u%2Fa%20b",
    );
    expect(sentRequests()[0]?.headers.get("Authorization")).toBe("Bearer tok-settings");
  });

  it("propagates the backend refusal code", async () => {
    setRespond(() => jsonResponse({ error_code: "APP_MODULE_DISABLED", message: "off" }, 403));

    let caught: unknown = null;
    try {
      await fetchAppModuleSettings("tok-settings");
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(ApiError);
    expect((caught as ApiError).status).toBe(403);
    expect((caught as ApiError).errorCode).toBe("APP_MODULE_DISABLED");
  });
});

describe("employee-app saves", () => {
  it("saves the company switch with PUT and a JSON boolean body", async () => {
    setRespond(() => jsonResponse({ moduleKey: "payslips", enabled: false }));

    const result = await saveCompanyModule("tok-settings", "payslips", false);

    expect(result).toEqual({ moduleKey: "payslips", enabled: false });
    const [request] = sentRequests();
    expect(request.method).toBe("PUT");
    expect(request.url).toBe("https://api.test.example/api/v1/app-modules/global");
    expect(request.headers.get("Authorization")).toBe("Bearer tok-settings");
    expect(request.headers.get("Content-Type")).toBe("application/json");
    expect(request.body).toEqual({ moduleKey: "payslips", enabled: false });
  });

  it("encodes the member id and sends null for the company choice", async () => {
    setRespond(() => jsonResponse({ moduleKey: "your_team", enabled: null }));

    const result = await saveMemberModule("tok-settings", "u/with space", "your_team", null);

    expect(result).toEqual({ moduleKey: "your_team", enabled: null });
    const [request] = sentRequests();
    expect(request.method).toBe("PUT");
    expect(request.url).toBe(
      "https://api.test.example/api/v1/members/u%2Fwith%20space/app-modules",
    );
    expect(request.headers.get("Authorization")).toBe("Bearer tok-settings");
    expect(request.headers.get("Content-Type")).toBe("application/json");
    expect(request.body).toEqual({ moduleKey: "your_team", enabled: null });
  });

  it("sends true/false overrides unchanged", async () => {
    setRespond((url) =>
      jsonResponse({ moduleKey: "create_jobs", enabled: url.includes("members") ? true : false }),
    );

    await saveMemberModule("tok-settings", "u-1", "create_jobs", true);
    await saveCompanyModule("tok-settings", "create_jobs", false);

    expect(sentRequests()[0]?.body).toEqual({ moduleKey: "create_jobs", enabled: true });
    expect(sentRequests()[1]?.body).toEqual({ moduleKey: "create_jobs", enabled: false });
  });

  it("passes a caller abort signal through to fetch on saveCompanyModule", async () => {
    let seen: AbortSignal | undefined;
    const realFetch = globalThis.fetch;
    globalThis.fetch = (async (_url: RequestInfo | URL, init?: RequestInit) => {
      seen = init?.signal ?? undefined;
      return jsonResponse({ moduleKey: "payslips", enabled: true });
    }) as unknown as typeof fetch;
    try {
      const controller = new AbortController();
      await saveCompanyModule("tok-settings", "payslips", true, controller.signal);
      expect(seen).toBeInstanceOf(AbortSignal);
      expect(seen?.aborted).toBe(false);
    } finally {
      globalThis.fetch = realFetch;
    }
  });
});
