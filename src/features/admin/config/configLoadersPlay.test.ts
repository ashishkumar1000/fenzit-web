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
import { adminConfigLoader } from "./configLoaders";

type LoaderArgs = Parameters<typeof adminConfigLoader>[0];

const OVERVIEW_PATH = "/api/v1/admin/play/overview";
const VITALS_PATH = "/api/v1/admin/play/vitals";
const REVIEWS_PATH = "/api/v1/admin/play/reviews";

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

function envelope<T>(data: T): Record<string, unknown> {
  return { data, fetchedAt: "2026-12-17T10:00:00.000Z", stale: false, error: null };
}

function overviewWire(): Record<string, unknown> {
  return {
    tracks: envelope([]),
    listing: envelope({
      defaultLanguage: "en",
      contactEmail: null,
      contactWebsite: null,
      listings: [],
      countries: null,
    }),
    anomalies: envelope([]),
  };
}

function vitalsWire(): Record<string, unknown> {
  const emptySeries = { daily: [], byVersion: [] };
  return {
    vitals: envelope({
      crash: emptySeries,
      anr: emptySeries,
      slowStart: null,
      slowRendering: null,
    }),
    issues: envelope([]),
    thresholds: { crash: 0.0109, anr: 0.0047 },
  };
}

function reviewsWire(): Record<string, unknown> {
  return {
    items: [],
    nextCursor: null,
    summary: { count: 0, avgStars: null, unreplied: 0, byStar: [0, 0, 0, 0, 0] },
    sync: envelope(null),
  };
}

function respondDefault(url: string): Response {
  if (url.endsWith("/users/me")) return jsonResponse(staffUser());
  if (url.endsWith(OVERVIEW_PATH)) return jsonResponse(overviewWire());
  if (url.endsWith(VITALS_PATH)) return jsonResponse(vitalsWire());
  if (url.includes(REVIEWS_PATH)) return jsonResponse(reviewsWire());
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

describe("adminConfigLoader — the reviews tab", () => {
  it("builds the BE query from safe URL filters and returns the parsed filters", async () => {
    const data = await adminConfigLoader(
      routerRequest(
        "/admin/config?tab=reviews&stars=5,1,1&unreplied=1&version=123&q=+crash+&limit=50&ignored=1",
      ),
    );

    expect(data.state).toBe("ok");
    if (data.state !== "ok" || data.tab !== "reviews") return;
    expect(data.filters).toEqual({
      stars: [1, 5],
      unreplied: true,
      versionCode: "123",
      q: "crash",
      limit: 50,
    });
    const reviewsRequest = sentRequests()[1];
    expect(reviewsRequest.method).toBe("GET");
    expect(reviewsRequest.headers.get("Authorization")).toBe("Bearer tok-config");
    const url = new URL(reviewsRequest.url);
    expect(url.pathname).toBe(REVIEWS_PATH);
    expect(url.searchParams.get("stars")).toBe("1,5");
    expect(url.searchParams.get("replied")).toBe("false");
    expect(url.searchParams.get("versionCode")).toBe("123");
    expect(url.searchParams.get("q")).toBe("crash");
    expect(url.searchParams.get("limit")).toBe("50");
    expect(url.searchParams.has("ignored")).toBe(false);
  });

  it("drops malformed URL filters and asks for the default page size", async () => {
    const data = await adminConfigLoader(
      routerRequest("/admin/config?tab=reviews&stars=0,6,x&version=abc&limit=10&q=+&unreplied=0"),
    );

    expect(data.state).toBe("ok");
    if (data.state !== "ok" || data.tab !== "reviews") return;
    expect(data.filters).toEqual({
      stars: [],
      unreplied: false,
      versionCode: "",
      q: "",
      limit: 25,
    });
    const url = new URL(sentRequests()[1].url);
    expect(url.searchParams.get("limit")).toBe("25");
    expect(url.searchParams.has("stars")).toBe(false);
    expect(url.searchParams.has("replied")).toBe(false);
    expect(url.searchParams.has("versionCode")).toBe(false);
    expect(url.searchParams.has("q")).toBe(false);
  });

  it("fails the reviews tab on a server error and keeps the session", async () => {
    setRespond((url) =>
      url.includes(REVIEWS_PATH)
        ? jsonResponse({ error_code: "PLAY_UPSTREAM_ERROR" }, 502)
        : respondDefault(url),
    );

    const data = await adminConfigLoader(routerRequest("/admin/config?tab=reviews"));

    expect(data).toEqual({ state: "failed", tab: "reviews" });
    expect(readSession()?.token).toBe("tok-config");
  });
});

describe("adminConfigLoader — the play tab", () => {
  it("loads overview and vitals and returns both parts", async () => {
    const data = await adminConfigLoader(routerRequest("/admin/config?tab=play"));

    expect(data.state).toBe("ok");
    if (data.state !== "ok" || data.tab !== "play") return;
    expect(data.overview.ok).toBe(true);
    expect(data.vitals.ok).toBe(true);
    if (data.overview.ok) expect(data.overview.value.tracks.stale).toBe(false);
    if (data.vitals.ok) expect(data.vitals.value.thresholds.crash).toBe(0.0109);
    const paths = sentRequests().map((request) => new URL(request.url).pathname);
    expect(paths).toEqual(["/api/v1/users/me", OVERVIEW_PATH, VITALS_PATH]);
    expect(sentTo(OVERVIEW_PATH)[0].headers.get("Authorization")).toBe("Bearer tok-config");
    expect(sentTo(VITALS_PATH)[0].headers.get("Authorization")).toBe("Bearer tok-config");
  });

  it("fails only the rejected part when one Play endpoint returns 500", async () => {
    setRespond((url) =>
      url.endsWith(OVERVIEW_PATH)
        ? jsonResponse({ error_code: "INTERNAL" }, 500)
        : respondDefault(url),
    );

    const data = await adminConfigLoader(routerRequest("/admin/config?tab=play"));

    expect(data.state).toBe("ok");
    if (data.state !== "ok" || data.tab !== "play") return;
    expect(data.overview).toEqual({ ok: false });
    expect(data.vitals.ok).toBe(true);
  });

  it("turns a 403 from either Play endpoint into forbidden", async () => {
    setRespond((url) =>
      url.endsWith(VITALS_PATH)
        ? jsonResponse({ error_code: "FORBIDDEN" }, 403)
        : respondDefault(url),
    );

    const data = await adminConfigLoader(routerRequest("/admin/config?tab=play"));

    expect(data).toEqual({ state: "forbidden" });
    expect(readSession()?.token).toBe("tok-config");
  });

  it("clears the session and redirects to login on a 401 from a Play endpoint", async () => {
    setRespond((url) =>
      url.endsWith(OVERVIEW_PATH)
        ? jsonResponse({ error_code: "UNAUTHORIZED" }, 401)
        : respondDefault(url),
    );

    const thrown = await captureError(() =>
      adminConfigLoader(routerRequest("/admin/config?tab=play")),
    );

    expect(thrown).toBeInstanceOf(Response);
    if (!(thrown instanceof Response)) return;
    expect(thrown.headers.get("Location")).toBe("/login");
    expect(readSession()).toBeNull();
  });
});
