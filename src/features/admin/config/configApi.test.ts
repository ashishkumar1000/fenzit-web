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
  fetchAppRoadblockConfig,
  parseAppRoadblockConfig,
  saveAppRoadblockConfig,
  type AppRoadblockConfig,
  type AppRoadblockSave,
} from "./configApi";

const PATH = "/api/v1/admin/config/app-roadblocks";

const wire = {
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
  lastChange: {
    android: { at: "2026-12-17T10:00:00.000Z", byName: "Asha" },
    ios: null,
    app: null,
    support: null,
  },
  liveAndroidVersion: "1.4.3",
};

const saveBody: AppRoadblockSave = {
  android: wire.android,
  ios: wire.ios,
  support: wire.support,
  app: { maintenanceBanner: "Notice", apiTimeoutMs: 30000 },
};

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

describe("fetchAppRoadblockConfig — the wire contract", () => {
  it("GETs the config with the bearer token and parses the answer", async () => {
    setRespond(() => jsonResponse(wire));

    const result = await fetchAppRoadblockConfig("tok-config");

    expect(result).toEqual({
      android: wire.android,
      ios: wire.ios,
      support: wire.support,
      app: wire.app,
      lastChange: {
        android: { at: "2026-12-17T10:00:00.000Z", byName: "Asha" },
        ios: null,
        app: null,
        support: null,
      },
      liveAndroidVersion: "1.4.3",
    });
    const requests = sentRequests();
    expect(requests).toHaveLength(1);
    expect(requests[0].method).toBe("GET");
    expect(requests[0].url.endsWith(PATH)).toBe(true);
    expect(requests[0].headers.get("Authorization")).toBe("Bearer tok-config");
    expect(requests[0].headers.get("Accept")).toBe("application/json");
    expect(requests[0].body).toBeUndefined();
  });

  it("propagates a 403 with its error_code and body", async () => {
    setRespond(() => jsonResponse({ error_code: "FORBIDDEN", message: "nope" }, 403));

    const error = await captureError(() => fetchAppRoadblockConfig("tok-config"));

    expect(error).toBeInstanceOf(ApiError);
    if (!(error instanceof ApiError)) return;
    expect(error.status).toBe(403);
    expect(error.errorCode).toBe("FORBIDDEN");
    expect(error.body).toEqual({ error_code: "FORBIDDEN", message: "nope" });
  });

  it("treats an empty 200 as a read error, not a blank config", async () => {
    setRespond(() => new Response("", { status: 200 }));

    const error = await captureError(() => fetchAppRoadblockConfig("tok-config"));

    expect(error).toBeInstanceOf(ApiError);
    if (!(error instanceof ApiError)) return;
    expect(error.status).toBe(200);
    expect(error.message).toBe("The server sent a response the app could not read.");
  });

  it("treats a 204 on the config read as unreadable", async () => {
    setRespond(() => new Response(null, { status: 204 }));

    const error = await captureError(() => fetchAppRoadblockConfig("tok-config"));

    expect(error).toBeInstanceOf(ApiError);
    if (!(error instanceof ApiError)) return;
    expect(error.status).toBe(0);
    expect(error.message).toBe("The server sent a response the app could not read.");
  });
});

describe("saveAppRoadblockConfig — the wire contract", () => {
  it("PUTs the config as JSON with auth and content-type headers", async () => {
    setRespond(() => jsonResponse(wire));

    const result = await saveAppRoadblockConfig("tok-save", saveBody);

    expect(result.android).toEqual(wire.android);
    const requests = sentRequests();
    expect(requests).toHaveLength(1);
    expect(requests[0].method).toBe("PUT");
    expect(requests[0].url.endsWith(PATH)).toBe(true);
    expect(requests[0].headers.get("Authorization")).toBe("Bearer tok-save");
    expect(requests[0].headers.get("Content-Type")).toBe("application/json");
    expect(requests[0].body).toEqual(saveBody);
  });

  it("propagates a 422 with the field errors body", async () => {
    setRespond(() =>
      jsonResponse({ error_code: "VALIDATION_ERROR", errors: { "ios.message": "Bad" } }, 422),
    );

    const error = await captureError(() => saveAppRoadblockConfig("tok-save", saveBody));

    expect(error).toBeInstanceOf(ApiError);
    if (!(error instanceof ApiError)) return;
    expect(error.status).toBe(422);
    expect(error.errorCode).toBe("VALIDATION_ERROR");
    expect(error.body).toEqual({
      error_code: "VALIDATION_ERROR",
      errors: { "ios.message": "Bad" },
    });
  });

  it("rejects a malformed 200 answer instead of returning a half-filled form", async () => {
    setRespond(() => jsonResponse({ ...wire, support: { email: "help@fenzit.com" } }));

    const error = await captureError(() => saveAppRoadblockConfig("tok-save", saveBody));

    expect(error).toBeInstanceOf(ApiError);
    if (!(error instanceof ApiError)) return;
    expect(error.status).toBe(0);
    expect(error.message).toBe("The server sent a response the app could not read.");
  });
});

describe("parseAppRoadblockConfig — malformed and optional fields", () => {
  it("fills defaults when app and lastChange are absent", () => {
    const parsed = parseAppRoadblockConfig({
      android: wire.android,
      ios: wire.ios,
      support: wire.support,
    });

    expect(parsed.app).toEqual({ maintenanceBanner: "", apiTimeoutMs: null });
    expect(parsed.lastChange).toEqual({ android: null, ios: null, app: null, support: null });
    expect(parsed.liveAndroidVersion).toBeUndefined();
  });

  it("rejects a time or banner value of the wrong shape instead of trusting it", () => {
    const parsed = parseAppRoadblockConfig({
      ...wire,
      app: { maintenanceBanner: 42, apiTimeoutMs: 30.5 },
      lastChange: {
        android: { at: "2026-12-17T10:00:00.000Z", byName: 42 },
        ios: { at: 123 },
        app: "no",
        support: null,
      },
      liveAndroidVersion: 143,
    });

    expect(parsed.app).toEqual({ maintenanceBanner: "", apiTimeoutMs: null });
    expect(parsed.lastChange.android).toEqual({
      at: "2026-12-17T10:00:00.000Z",
      byName: null,
    });
    expect(parsed.lastChange.ios).toBeNull();
    expect(parsed.lastChange.app).toBeNull();
    expect(parsed.liveAndroidVersion).toBeUndefined();
  });

  it("keeps a zero timeout and a null live version as meaningful values", () => {
    const parsed = parseAppRoadblockConfig({
      ...wire,
      app: { maintenanceBanner: "Nice", apiTimeoutMs: 0 },
      liveAndroidVersion: null,
    });

    expect(parsed.app).toEqual({ maintenanceBanner: "Nice", apiTimeoutMs: 0 });
    expect(parsed.liveAndroidVersion).toBeNull();
  });

  it.each([
    ["null", null],
    ["text", "nope"],
    ["array", []],
    ["missing android", { ...wire, android: undefined }],
    [
      "android missing message",
      { ...wire, android: { minVersion: "1.4.0", storeUrl: "https://play.google.com" } },
    ],
    ["missing support", { ...wire, support: undefined }],
    ["support email not a string", { ...wire, support: { email: 1, phone: "+91" } }],
    ["support phone not a string", { ...wire, support: { email: "help@fenzit.com" } }],
  ])("throws a read error for %s", (_label, value) => {
    expect(() => parseAppRoadblockConfig(value)).toThrow(
      "The server sent a response the app could not read.",
    );
  });

  it("accepts the minimal valid config as a full typed shape", () => {
    const parsed: AppRoadblockConfig = parseAppRoadblockConfig({
      android: wire.android,
      ios: wire.ios,
      support: wire.support,
    });

    expect(parsed.android.minVersion).toBe("1.4.0");
    expect(parsed.ios.storeUrl).toBe("https://apps.apple.com/app/id0000000000");
  });
});
