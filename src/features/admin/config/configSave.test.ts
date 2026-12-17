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
import { saveConfig } from "./configSave";

const PATH = "/api/v1/admin/config/app-roadblocks";
const signal = new AbortController().signal;

const savedWire = {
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

function validFields(overrides: Record<string, string> = {}): Record<string, string> {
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

function formFrom(fields: Record<string, string>, omit: string[] = []): FormData {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) {
    if (!omit.includes(key)) form.set(key, value);
  }
  return form;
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
beforeEach(() => installFetchMock());
afterEach(() => restoreFetchMock());

describe("saveConfig — valid saves", () => {
  it("PUTs the trimmed form once and reports saved", async () => {
    setRespond(() => jsonResponse(savedWire));
    const fields = validFields({
      "android.minVersion": " 1.4.0 ",
      "support.phone": " +91 92792 30451 ",
      "app.apiTimeoutMs": "45",
      storedTimeoutMs: "30000",
    });

    const result = await saveConfig("tok-save", formFrom(fields), signal);

    expect(result).toEqual({ kind: "config", state: "saved" });
    const requests = sentRequests();
    expect(requests).toHaveLength(1);
    expect(requests[0].method).toBe("PUT");
    expect(requests[0].url.endsWith(PATH)).toBe(true);
    expect(requests[0].headers.get("Authorization")).toBe("Bearer tok-save");
    expect(requests[0].headers.get("Content-Type")).toBe("application/json");
    expect(requests[0].body).toEqual({
      android: savedWire.android,
      ios: savedWire.ios,
      support: savedWire.support,
      app: { maintenanceBanner: "Notice", apiTimeoutMs: 45000 },
    });
  });

  it("omits app when an old page has no app fields, even if other fields are valid", async () => {
    setRespond(() => jsonResponse(savedWire));
    const fields = validFields();
    const form = formFrom(fields, ["app.maintenanceBanner", "app.apiTimeoutMs", "storedTimeoutMs"]);

    const result = await saveConfig("tok-save", form, signal);

    expect(result).toEqual({ kind: "config", state: "saved" });
    expect(sentRequests()[0].body).not.toHaveProperty("app");
  });

  it("preserves a stored non-whole-second timeout while the field is unchanged", async () => {
    setRespond(() => jsonResponse(savedWire));
    const fields = validFields({ "app.apiTimeoutMs": "31", storedTimeoutMs: "30500" });

    await saveConfig("tok-save", formFrom(fields), signal);

    const body = sentRequests()[0].body as { app?: { apiTimeoutMs?: number } };
    expect(body.app?.apiTimeoutMs).toBe(30500);
  });

  it("ignores a non-integer stored timeout and converts the typed seconds", async () => {
    setRespond(() => jsonResponse(savedWire));
    const fields = validFields({ "app.apiTimeoutMs": "45", storedTimeoutMs: "30000.5" });

    await saveConfig("tok-save", formFrom(fields), signal);

    const body = sentRequests()[0].body as { app?: { apiTimeoutMs?: number } };
    expect(body.app?.apiTimeoutMs).toBe(45000);
  });
});

describe("saveConfig — validation and server answers", () => {
  it("returns client field errors and sends nothing", async () => {
    const result = await saveConfig(
      "tok-save",
      formFrom(validFields({ "support.email": "not-an-email" })),
      signal,
    );

    expect(result).toEqual({
      kind: "config",
      state: "invalid",
      message: "Check the highlighted fields and try again.",
      fieldErrors: { "support.email": "Enter a valid email address, like name@fenzit.com." },
    });
    expect(sentRequests()).toHaveLength(0);
  });

  it("keeps only known string field errors from a 422 body", async () => {
    setRespond(() =>
      jsonResponse(
        {
          error_code: "VALIDATION_ERROR",
          errors: {
            "android.minVersion": "Use a version that exists.",
            "support.email": "Use a work address.",
            extra: "ignored",
            "ios.message": 42,
          },
        },
        422,
      ),
    );

    const result = await saveConfig("tok-save", formFrom(validFields()), signal);

    expect(result).toEqual({
      kind: "config",
      state: "invalid",
      message: "Check the highlighted fields and try again.",
      fieldErrors: {
        "android.minVersion": "Use a version that exists.",
        "support.email": "Use a work address.",
      },
    });
  });

  it("returns forbidden on a 403", async () => {
    setRespond(() => jsonResponse({ error_code: "FORBIDDEN" }, 403));

    const result = await saveConfig("tok-save", formFrom(validFields()), signal);

    expect(result).toEqual({ state: "forbidden" });
  });

  it("rethrows 401 so the route can end the dead session", async () => {
    setRespond(() => jsonResponse({ error_code: "UNAUTHORIZED" }, 401));

    const error = await captureError(() => saveConfig("tok-save", formFrom(validFields()), signal));

    expect(error).toBeInstanceOf(ApiError);
    if (!(error instanceof ApiError)) return;
    expect(error.status).toBe(401);
  });

  it("rethrows the failure when the request was aborted", async () => {
    const controller = new AbortController();
    controller.abort();
    setRespond(() => jsonResponse({ error_code: "INTERNAL" }, 500));

    const error = await captureError(() =>
      saveConfig("tok-save", formFrom(validFields()), controller.signal),
    );

    expect(error).toBeInstanceOf(ApiError);
    if (!(error instanceof ApiError)) return;
    expect(error.status).toBe(500);
  });

  it("maps a server failure to the plain retry sentence", async () => {
    setRespond(() => jsonResponse({ error_code: "INTERNAL" }, 500));

    const result = await saveConfig("tok-save", formFrom(validFields()), signal);

    expect(result).toEqual({
      kind: "config",
      state: "error",
      message: "Something went wrong. Please try again in a few moments.",
    });
  });

  it("maps a known error_code on a non-422 status", async () => {
    setRespond(() => jsonResponse({ error_code: "VALIDATION_ERROR" }, 400));

    const result = await saveConfig("tok-save", formFrom(validFields()), signal);

    expect(result).toEqual({
      kind: "config",
      state: "error",
      message: "Please correct the highlighted details and try again.",
    });
  });

  it("maps a network failure to the connection sentence", async () => {
    setRespond(() => {
      throw new TypeError("network down");
    });

    const result = await saveConfig("tok-save", formFrom(validFields()), signal);

    expect(result).toEqual({
      kind: "config",
      state: "error",
      message:
        "Could not connect to the server. Please check your internet connection and try again.",
    });
  });

  it("treats a 204 save answer as an unreadable error, never saved", async () => {
    setRespond(() => new Response(null, { status: 204 }));

    const result = await saveConfig("tok-save", formFrom(validFields()), signal);

    expect(result).toEqual({
      kind: "config",
      state: "error",
      message: "The server sent a response the app could not read.",
    });
  });

  it("treats an empty 200 save answer as an error, never saved", async () => {
    setRespond(() => new Response("", { status: 200 }));

    const result = await saveConfig("tok-save", formFrom(validFields()), signal);

    expect(result).toEqual({
      kind: "config",
      state: "error",
      message: "Something went wrong. Please try again.",
    });
  });
});
