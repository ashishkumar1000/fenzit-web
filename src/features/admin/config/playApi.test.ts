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
import { fetchPlayOverview, fetchPlayVitals } from "./playApi";

const BASE = "https://api.test.example/api/v1/admin/play";
const UNREADABLE = "The server sent a response the app could not read.";

beforeAll(() => useApiBase());
afterAll(() => clearApiBase());
beforeEach(() => installFetchMock());
afterEach(() => restoreFetchMock());

const envelope = <T>(data: T | null, overrides: Record<string, unknown> = {}) => ({
  data,
  fetchedAt: "2026-12-17T10:00:00.000Z",
  stale: false,
  error: null,
  ...overrides,
});

describe("fetchPlayOverview", () => {
  it("reads the three envelopes from the overview endpoint with the bearer token", async () => {
    const tracks = [{ track: "production", releases: [] }];
    setRespond(() =>
      jsonResponse({
        tracks: envelope(tracks, { stale: true, error: "unavailable" }),
        listing: envelope(null, { error: "permission" }),
        anomalies: envelope([], { error: "mystery" }),
      }),
    );

    const result = await fetchPlayOverview("t-ov");

    const [request] = sentRequests();
    expect(request.url).toBe(`${BASE}/overview`);
    expect(request.method).toBe("GET");
    expect(request.headers.get("Authorization")).toBe("Bearer t-ov");
    expect(request.headers.get("Accept")).toBe("application/json");
    expect(result.tracks.data).toEqual(tracks);
    expect(result.tracks.stale).toBe(true);
    expect(result.tracks.error).toBe("unavailable");
    expect(result.listing).toEqual({
      data: null,
      fetchedAt: "2026-12-17T10:00:00.000Z",
      stale: false,
      error: "permission",
    });
    expect(result.anomalies.error).toBeNull();
    expect(sentRequests()).toHaveLength(1);
  });

  it("normalises missing data, non-string fetchedAt and unknown errors", async () => {
    setRespond(() =>
      jsonResponse({
        tracks: { stale: false },
        listing: { stale: false, fetchedAt: 123, error: "not_a_known_code" },
        anomalies: { stale: false, error: "not_configured" },
      }),
    );

    const result = await fetchPlayOverview("t-ov");

    expect(result.tracks.data).toBeNull();
    expect(result.tracks.fetchedAt).toBeNull();
    expect(result.tracks.error).toBeNull();
    expect(result.listing.fetchedAt).toBeNull();
    expect(result.listing.error).toBeNull();
    expect(result.anomalies.error).toBe("not_configured");
  });

  it("rejects an unreadable overview, a 204 read or an envelope without stale", async () => {
    setRespond(() => jsonResponse([]));
    await expect(fetchPlayOverview("t-ov")).rejects.toMatchObject({
      status: 0,
      message: UNREADABLE,
    });

    installFetchMock();
    setRespond(() => new Response(null, { status: 204 }));
    await expect(fetchPlayOverview("t-ov")).rejects.toMatchObject({
      status: 0,
      message: UNREADABLE,
    });

    installFetchMock();
    setRespond(() =>
      jsonResponse({
        tracks: { data: [], fetchedAt: null, error: null },
        listing: envelope(null),
        anomalies: envelope([]),
      }),
    );
    await expect(fetchPlayOverview("t-ov")).rejects.toBeInstanceOf(ApiError);
  });

  it("surfaces a server refusal as ApiError instead of an empty overview", async () => {
    setRespond(() => jsonResponse({ error_code: "FORBIDDEN" }, 403));

    await expect(fetchPlayOverview("t-ov")).rejects.toMatchObject({
      status: 403,
      errorCode: "FORBIDDEN",
    });
  });
});

describe("fetchPlayVitals", () => {
  it("reads vitals, issues and the server thresholds", async () => {
    const crash = { daily: [], byVersion: [] };
    const anr = { daily: [], byVersion: [] };
    setRespond(() =>
      jsonResponse({
        vitals: envelope({ crash, anr, slowStart: 0.2, slowRendering: 0.1 }),
        issues: envelope([]),
        thresholds: { crash: 0.02, anr: 0.005 },
      }),
    );

    const result = await fetchPlayVitals("t-vit");

    const [request] = sentRequests();
    expect(request.url).toBe(`${BASE}/vitals`);
    expect(request.method).toBe("GET");
    expect(request.headers.get("Authorization")).toBe("Bearer t-vit");
    expect(result.vitals.data?.slowStart).toBe(0.2);
    expect(result.issues.data).toEqual([]);
    expect(result.thresholds).toEqual({ crash: 0.02, anr: 0.005 });
  });

  it("falls back to Play's default thresholds when the server sends no numbers", async () => {
    setRespond(() =>
      jsonResponse({
        vitals: envelope(null),
        issues: envelope(null),
        thresholds: { crash: "high", anr: null },
      }),
    );

    const result = await fetchPlayVitals("t-vit");

    expect(result.thresholds).toEqual({ crash: 0.0109, anr: 0.0047 });
  });

  it("rejects a body with no thresholds object or a malformed vitals envelope", async () => {
    setRespond(() => jsonResponse({ vitals: envelope(null), issues: envelope(null) }));
    await expect(fetchPlayVitals("t-vit")).rejects.toMatchObject({
      status: 0,
      message: UNREADABLE,
    });

    installFetchMock();
    setRespond(() =>
      jsonResponse({
        vitals: { stale: "no" },
        issues: envelope(null),
        thresholds: { crash: 0.01, anr: 0.005 },
      }),
    );
    await expect(fetchPlayVitals("t-vit")).rejects.toBeInstanceOf(ApiError);
  });
});
