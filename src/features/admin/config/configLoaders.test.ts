import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { FALLBACK_COUNTRY_CODES } from "../../../services/countryCodes";
import { clearSession, readSession, writeSession } from "../../../services/session";
import {
  clearApiBase,
  installFetchMock,
  jsonResponse,
  restoreFetchMock,
  sentRequests,
  sentTo,
  setRespond,
  useApiBase,
} from "../../../testing/fetchMock";
import { adminConfigLoader, tabFromUrl } from "./configLoaders";

type LoaderArgs = Parameters<typeof adminConfigLoader>[0];

const CONFIG_PATH = "/api/v1/admin/config/app-roadblocks";
const COUNTRIES_PATH = "/api/v1/country-codes";

function staffUser(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: "u-staff",
    name: "Staff Probe",
    role: "employee",
    platformAdmin: true,
    email: "staff@fenzit.com",
    countryCode: "+91",
    phoneNumber: "9876543210",
    employeeCode: null,
    status: "active",
    ...overrides,
  };
}

function configWire(): Record<string, unknown> {
  return {
    android: {
      minVersion: "1.4.0",
      message: "Please update.",
      storeUrl: "https://play.google.com/store/apps/details?id=com.fenzit",
    },
    ios: {
      minVersion: "1.0.0",
      message: "Please update.",
      storeUrl: "https://apps.apple.com/app/id0000000000",
    },
    support: { email: "help@fenzit.com", phone: "+919279230451" },
    app: { maintenanceBanner: "Notice", apiTimeoutMs: 30000 },
    lastChange: { android: null, ios: null, app: null, support: null },
    liveAndroidVersion: "1.4.3",
  };
}

function respondDefault(url: string): Response {
  if (url.endsWith("/users/me")) return jsonResponse(staffUser());
  if (url.endsWith(CONFIG_PATH)) return jsonResponse(configWire());
  if (url.endsWith(COUNTRIES_PATH)) {
    return jsonResponse([{ dialCode: "+91", countryName: "India", iso2: "IN" }]);
  }
  throw new TypeError(`offline in tests: ${url}`);
}

function routerRequest(path: string): LoaderArgs {
  return {
    request: new Request(`https://console.test${path}`),
    params: {},
  } as unknown as LoaderArgs;
}

async function captureError(run: () => Promise<unknown>): Promise<unknown> {
  try {
    await run();
  } catch (error) {
    return error;
  }
  throw new Error("expected the call to fail");
}

beforeAll(() => useApiBase());
afterAll(() => clearApiBase());
beforeEach(() => {
  installFetchMock();
  setRespond(respondDefault);
  writeSession({ token: "tok-config", name: "Staff Probe" });
});
afterEach(() => {
  restoreFetchMock();
  clearSession();
  window.localStorage.clear();
});

describe("tabFromUrl", () => {
  it("reads each known tab and falls back to mobile for missing or unknown values", () => {
    expect(tabFromUrl(new URL("https://console.test/admin/config"))).toBe("mobile");
    for (const tab of ["mobile", "play", "reviews", "support"] as const) {
      expect(tabFromUrl(new URL(`https://console.test/admin/config?tab=${tab}`))).toBe(tab);
    }
    expect(tabFromUrl(new URL("https://console.test/admin/config?tab=unknown"))).toBe("mobile");
    expect(tabFromUrl(new URL("https://console.test/admin/config?tab=PLAY"))).toBe("mobile");
  });
});

describe("adminConfigLoader — access and the mobile tab", () => {
  it.each([
    ["an owner", "company_admin"],
    ["a member", "employee"],
  ])("refuses %s as forbidden before reading any tab data", async (_label, role) => {
    setRespond((url) =>
      url.endsWith("/users/me")
        ? jsonResponse(staffUser({ role, platformAdmin: false }))
        : jsonResponse({}),
    );

    const data = await adminConfigLoader(routerRequest("/admin/config?tab=support"));

    expect(data).toEqual({ state: "forbidden" });
    const requests = sentRequests();
    expect(requests).toHaveLength(1);
    expect(requests[0].url.endsWith("/users/me")).toBe(true);
  });

  it("redirects a signed-out caller to login before any API read", async () => {
    clearSession();

    const thrown = await captureError(() => adminConfigLoader(routerRequest("/admin/config")));

    expect(thrown).toBeInstanceOf(Response);
    if (!(thrown instanceof Response)) return;
    expect(thrown.headers.get("Location")).toBe("/login");
    expect(sentRequests()).toHaveLength(0);
  });

  it("loads the mobile config and calls only the identity and config endpoints", async () => {
    const data = await adminConfigLoader(routerRequest("/admin/config"));

    expect(data.state).toBe("ok");
    if (data.state !== "ok" || data.tab !== "mobile") return;
    expect(data.config.android.minVersion).toBe("1.4.0");
    expect(data.config.liveAndroidVersion).toBe("1.4.3");
    const requests = sentRequests();
    expect(requests).toHaveLength(2);
    expect(requests[0].url.endsWith("/users/me")).toBe(true);
    expect(requests[0].headers.get("Authorization")).toBe("Bearer tok-config");
    const config = sentTo(CONFIG_PATH)[0];
    expect(config.method).toBe("GET");
    expect(config.headers.get("Authorization")).toBe("Bearer tok-config");
  });

  it("returns forbidden on a 403 from the config endpoint and keeps the session", async () => {
    setRespond((url) =>
      url.endsWith(CONFIG_PATH)
        ? jsonResponse({ error_code: "FORBIDDEN" }, 403)
        : respondDefault(url),
    );

    const data = await adminConfigLoader(routerRequest("/admin/config"));

    expect(data).toEqual({ state: "forbidden" });
    expect(readSession()?.token).toBe("tok-config");
  });

  it.each([
    ["a server error", () => jsonResponse({ error_code: "INTERNAL" }, 500)],
    ["a malformed 200", () => jsonResponse({ support: { email: 42 } })],
  ])("turns %s into a failed tab without ending the session", async (_label, response) => {
    setRespond((url) => (url.endsWith(CONFIG_PATH) ? response() : respondDefault(url)));

    const data = await adminConfigLoader(routerRequest("/admin/config"));

    expect(data).toEqual({ state: "failed", tab: "mobile" });
    expect(readSession()?.token).toBe("tok-config");
  });

  it("clears the session and redirects to login on a 401", async () => {
    setRespond((url) =>
      url.endsWith(CONFIG_PATH)
        ? jsonResponse({ error_code: "UNAUTHORIZED" }, 401)
        : respondDefault(url),
    );

    const thrown = await captureError(() => adminConfigLoader(routerRequest("/admin/config")));

    expect(thrown).toBeInstanceOf(Response);
    if (!(thrown instanceof Response)) return;
    expect(thrown.headers.get("Location")).toBe("/login");
    expect(readSession()).toBeNull();
  });

  it("rethrows a cancelled request instead of reporting a failed tab", async () => {
    const controller = new AbortController();
    controller.abort();
    const request = new Request("https://console.test/admin/config", {
      signal: controller.signal,
    });
    const args = { request, params: {} } as unknown as LoaderArgs;

    const thrown = await captureError(() => adminConfigLoader(args));

    expect((thrown as { name?: string }).name).toBe("AbortError");
    expect(sentRequests()).toHaveLength(0);
    expect(readSession()?.token).toBe("tok-config");
  });
});

describe("adminConfigLoader — the support tab", () => {
  it("loads the config and the public country codes together", async () => {
    const data = await adminConfigLoader(routerRequest("/admin/config?tab=support"));

    expect(data.state).toBe("ok");
    if (data.state !== "ok" || data.tab !== "support") return;
    expect(data.config.support.email).toBe("help@fenzit.com");
    expect(data.countries).toEqual([{ dialCode: "+91", countryName: "India", iso2: "IN" }]);
    expect(sentTo(CONFIG_PATH)[0].headers.get("Authorization")).toBe("Bearer tok-config");
    expect(sentTo(COUNTRIES_PATH)[0].headers.get("Authorization")).toBeNull();
  });

  it.each([
    ["an empty list", () => jsonResponse([])],
    ["a failed country read", () => jsonResponse({ error_code: "INTERNAL" }, 500)],
  ])("falls back to India on %s and still shows the config", async (_label, response) => {
    setRespond((url) => (url.endsWith(COUNTRIES_PATH) ? response() : respondDefault(url)));

    const data = await adminConfigLoader(routerRequest("/admin/config?tab=support"));

    expect(data.state).toBe("ok");
    if (data.state !== "ok" || data.tab !== "support") return;
    expect(data.countries).toEqual(FALLBACK_COUNTRY_CODES);
    expect(data.config.support.phone).toBe("+919279230451");
  });
});
