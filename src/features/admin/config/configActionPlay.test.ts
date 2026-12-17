import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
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
const PLAY_BASE = "/api/v1/admin/play";

function staffUser(): Record<string, unknown> {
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
  };
}

function post(fields: Record<string, string>): ActionArgs {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.set(key, value);
  const request = new Request("https://console.test/admin/config", { method: "POST", body: form });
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

describe("adminConfigAction — Play intents", () => {
  it("sends a reply intent to the review reply endpoint with a normalised body", async () => {
    respondWith((url) => {
      if (url.includes(`${PLAY_BASE}/reviews/`)) {
        return jsonResponse({
          replyText: "Thanks",
          replyUpdatedAt: "2026-12-17T10:00:00.000Z",
        });
      }
      throw new TypeError(`offline in tests: ${url}`);
    });

    const result = await adminConfigAction(
      post({ intent: "reply", reviewId: "r/1", replyText: " Thanks\r\n" }),
    );

    expect(result).toEqual({ kind: "reply", state: "sent", reviewId: "r/1" });
    const request = sentRequests()[1];
    expect(request.method).toBe("POST");
    expect(new URL(request.url).pathname).toBe("/api/v1/admin/play/reviews/r%2F1/reply");
    expect(request.headers.get("Authorization")).toBe("Bearer tok-config");
    expect(request.headers.get("Content-Type")).toBe("application/json");
    expect(request.body).toEqual({ replyText: "Thanks" });
    expect(sentTo(CONFIG_PATH)).toHaveLength(0);
  });

  it("sends a rollout intent to the production rollout endpoint", async () => {
    respondWith((url) => {
      if (url.endsWith(`${PLAY_BASE}/releases/production/rollout`)) {
        return jsonResponse({ changed: true, status: "inProgress", userFraction: 0.25 });
      }
      throw new TypeError(`offline in tests: ${url}`);
    });

    const result = await adminConfigAction(
      post({
        intent: "rollout",
        action: "set_fraction",
        expectedVersionCode: "42",
        userFraction: "0.25",
      }),
    );

    expect(result).toEqual({
      kind: "rollout",
      state: "done",
      result: { changed: true, status: "inProgress", userFraction: 0.25 },
    });
    const request = sentRequests()[1];
    expect(request.method).toBe("POST");
    expect(new URL(request.url).pathname).toBe("/api/v1/admin/play/releases/production/rollout");
    expect(request.headers.get("Authorization")).toBe("Bearer tok-config");
    expect(request.headers.get("Content-Type")).toBe("application/json");
    expect(request.body).toEqual({
      action: "set_fraction",
      expectedVersionCode: 42,
      userFraction: 0.25,
    });
    expect(sentTo(CONFIG_PATH)).toHaveLength(0);
  });

  it("sends a refresh intent to the Play refresh endpoint with the chosen kinds", async () => {
    respondWith((url) => {
      if (url.endsWith(`${PLAY_BASE}/refresh`)) {
        return jsonResponse({ started: ["tracks"], skipped: ["reviews"] });
      }
      throw new TypeError(`offline in tests: ${url}`);
    });

    const result = await adminConfigAction(post({ intent: "refresh", kinds: "tracks,reviews" }));

    expect(result).toEqual({
      kind: "refresh",
      state: "started",
      started: ["tracks"],
      skipped: ["reviews"],
    });
    const request = sentRequests()[1];
    expect(request.method).toBe("POST");
    expect(new URL(request.url).pathname).toBe("/api/v1/admin/play/refresh");
    expect(request.headers.get("Authorization")).toBe("Bearer tok-config");
    expect(request.headers.get("Content-Type")).toBe("application/json");
    expect(request.body).toEqual({ kinds: ["tracks", "reviews"] });
    expect(sentTo(CONFIG_PATH)).toHaveLength(0);
  });

  it("turns a 403 from a Play intent into forbidden and keeps the session", async () => {
    respondWith((url) => {
      if (url.includes(`${PLAY_BASE}/reviews/`)) {
        return jsonResponse({ error_code: "FORBIDDEN" }, 403);
      }
      throw new TypeError(`offline in tests: ${url}`);
    });

    const result = await adminConfigAction(
      post({ intent: "reply", reviewId: "r-1", replyText: "Thanks" }),
    );

    expect(result).toEqual({ state: "forbidden" });
    expect(readSession()?.token).toBe("tok-config");
  });

  it("clears the session and redirects to login on a 401 from a Play intent", async () => {
    respondWith((url) => {
      if (url.endsWith(`${PLAY_BASE}/refresh`)) {
        return jsonResponse({ error_code: "UNAUTHORIZED" }, 401);
      }
      throw new TypeError(`offline in tests: ${url}`);
    });

    const thrown = await captureError(() =>
      adminConfigAction(post({ intent: "refresh", kinds: "tracks" })),
    );

    expect(thrown).toBeInstanceOf(Response);
    if (!(thrown instanceof Response)) return;
    expect(thrown.headers.get("Location")).toBe("/login");
    expect(readSession()).toBeNull();
  });

  it("reports a Play transport failure as a refresh error", async () => {
    respondWith((url) => {
      if (url.endsWith(`${PLAY_BASE}/refresh`)) throw new TypeError("network down");
      throw new TypeError(`offline in tests: ${url}`);
    });

    const result = await adminConfigAction(post({ intent: "refresh", kinds: "tracks" }));

    expect(result).toEqual({
      kind: "refresh",
      state: "error",
      message:
        "Could not connect to the server. Please check your internet connection and try again.",
    });
  });
});
