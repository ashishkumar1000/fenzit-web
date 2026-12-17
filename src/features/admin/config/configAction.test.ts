import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { ApiError } from "../../../services/api";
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
import { adminConfigAction } from "./configLoaders";

type ActionArgs = Parameters<typeof adminConfigAction>[0];

const CONFIG_PATH = "/api/v1/admin/config/app-roadblocks";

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
  };
}

function validConfigFields(overrides: Record<string, string> = {}): Record<string, string> {
  return {
    "android.minVersion": "1.4.0",
    "android.storeUrl": "https://play.google.com/store/apps/details?id=com.fenzit",
    "android.message": "Please update.",
    "ios.minVersion": "1.0.0",
    "ios.storeUrl": "https://apps.apple.com/app/id0000000000",
    "ios.message": "Please update.",
    "support.email": "help@fenzit.com",
    "support.phone": "+91 92792 30451",
    "app.maintenanceBanner": "Notice",
    "app.apiTimeoutMs": "30",
    storedTimeoutMs: "30000",
    ...overrides,
  };
}

function post(fields: Record<string, string>, method = "POST"): ActionArgs {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.set(key, value);
  const request = new Request("https://console.test/admin/config", { method, body: form });
  return { request, params: {} } as unknown as ActionArgs;
}

function respondWith(responder: (url: string) => Response): void {
  setRespond((url) => (url.endsWith("/users/me") ? jsonResponse(staffUser()) : responder(url)));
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
  writeSession({ token: "tok-config", name: "Staff Probe" });
});
afterEach(() => {
  restoreFetchMock();
  clearSession();
  window.localStorage.clear();
});

describe("adminConfigAction — access", () => {
  it("refuses a non-staff caller as forbidden before dispatching any intent", async () => {
    setRespond((url) =>
      url.endsWith("/users/me")
        ? jsonResponse(staffUser({ platformAdmin: false, role: "company_admin" }))
        : jsonResponse({}),
    );

    const result = await adminConfigAction(
      post({ ...validConfigFields(), intent: "save-config" }, "PUT"),
    );

    expect(result).toEqual({ state: "forbidden" });
    const requests = sentRequests();
    expect(requests).toHaveLength(1);
    expect(requests[0].url.endsWith("/users/me")).toBe(true);
  });

  it("redirects a signed-out caller to login before reading the form", async () => {
    clearSession();

    const thrown = await captureError(() =>
      adminConfigAction(post({ ...validConfigFields(), intent: "save-config" }, "PUT")),
    );

    expect(thrown).toBeInstanceOf(Response);
    if (!(thrown instanceof Response)) return;
    expect(thrown.headers.get("Location")).toBe("/login");
    expect(sentRequests()).toHaveLength(0);
  });

  it("rethrows an identity read failure instead of reporting forbidden or saving", async () => {
    setRespond((url) => {
      if (url.endsWith("/users/me")) return jsonResponse({ error_code: "INTERNAL" }, 500);
      throw new TypeError(`offline in tests: ${url}`);
    });

    const thrown = await captureError(() =>
      adminConfigAction(post({ ...validConfigFields(), intent: "save-config" }, "PUT")),
    );

    expect(thrown).toBeInstanceOf(ApiError);
    if (!(thrown instanceof ApiError)) return;
    expect(thrown.status).toBe(500);
    expect(sentRequests()).toHaveLength(1);
  });
});

describe("adminConfigAction — the config save intent", () => {
  it("routes a missing intent to the config save and returns saved", async () => {
    respondWith((url) => {
      if (url.endsWith(CONFIG_PATH)) return jsonResponse(configWire());
      throw new TypeError(`offline in tests: ${url}`);
    });

    const result = await adminConfigAction(post(validConfigFields(), "PUT"));

    expect(result).toEqual({ kind: "config", state: "saved" });
    const requests = sentRequests();
    expect(requests).toHaveLength(2);
    const save = sentTo(CONFIG_PATH)[0];
    expect(save.method).toBe("PUT");
    expect(save.headers.get("Authorization")).toBe("Bearer tok-config");
    expect(save.headers.get("Content-Type")).toBe("application/json");
    expect(save.body).toMatchObject({
      support: { email: "help@fenzit.com", phone: "+919279230451" },
      app: { maintenanceBanner: "Notice", apiTimeoutMs: 30000 },
    });
  });

  it("clears the session and redirects to login on a 401 config save", async () => {
    respondWith((url) => {
      if (url.endsWith(CONFIG_PATH)) {
        return jsonResponse({ error_code: "UNAUTHORIZED" }, 401);
      }
      throw new TypeError(`offline in tests: ${url}`);
    });

    const thrown = await captureError(() =>
      adminConfigAction(post({ ...validConfigFields(), intent: "save-config" }, "PUT")),
    );

    expect(thrown).toBeInstanceOf(Response);
    if (!(thrown instanceof Response)) return;
    expect(thrown.headers.get("Location")).toBe("/login");
    expect(readSession()).toBeNull();
  });
});
