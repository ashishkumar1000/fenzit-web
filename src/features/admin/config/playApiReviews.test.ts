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
  fetchPlayReviews,
  PLAY_WRITE_TIMEOUT_MS,
  refreshPlay,
  replyToReview,
  updateRollout,
  type SyncKind,
} from "./playApi";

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

describe("fetchPlayReviews", () => {
  const sync = envelope(null);

  it("omits the query string for an empty filter query and fills summary defaults", async () => {
    setRespond(() => jsonResponse({ items: [], summary: {}, nextCursor: null, sync }));

    const result = await fetchPlayReviews("t-rev", new URLSearchParams());

    const [request] = sentRequests();
    expect(request.url).toBe(`${BASE}/reviews`);
    expect(request.method).toBe("GET");
    expect(request.headers.get("Authorization")).toBe("Bearer t-rev");
    expect(result.nextCursor).toBeNull();
    expect(result.summary).toEqual({
      count: 0,
      avgStars: null,
      unreplied: 0,
      byStar: [0, 0, 0, 0, 0],
    });
    expect(result.sync).toEqual(sync);
  });

  it("forwards the query, maps rows and drops rows missing required fields", async () => {
    setRespond(() =>
      jsonResponse({
        items: [
          {
            review_id: "r-1",
            author_name: "Asha",
            star_rating: 4,
            text: "Good",
            language: "en",
            app_version_name: "1.5.0",
            app_version_code: 150,
            device: "Pixel 8",
            android_os_version: 35,
            thumbs_up: 3,
            review_updated_at: "2026-12-16T08:00:00Z",
            reply_text: "Thanks",
            reply_updated_at: "2026-12-16T09:00:00Z",
          },
          { review_id: "r-2", star_rating: 5, review_updated_at: "2026-12-16T08:00:00Z" },
          { review_id: "r-bad" },
          { review_id: "r-stars", star_rating: "5", review_updated_at: "2026-12-16T08:00:00Z" },
          { review_id: 7, star_rating: 5, review_updated_at: "2026-12-16T08:00:00Z" },
          "not a row",
        ],
        summary: { count: 2, avgStars: 4.5, unreplied: 1, byStar: [1, "x", 3, 4, 5, 6] },
        nextCursor: "next-1",
        sync,
      }),
    );
    const query = new URLSearchParams({ stars: "1,2", replied: "false", limit: "25" });

    const result = await fetchPlayReviews("t-rev", query);

    const [request] = sentRequests();
    expect(request.url).toBe(`${BASE}/reviews?stars=1%2C2&replied=false&limit=25`);
    expect(result.items).toHaveLength(2);
    expect(result.items[0]).toEqual({
      reviewId: "r-1",
      author: "Asha",
      stars: 4,
      text: "Good",
      language: "en",
      versionName: "1.5.0",
      versionCode: 150,
      device: "Pixel 8",
      androidVersion: 35,
      thumbsUp: 3,
      updatedAt: "2026-12-16T08:00:00Z",
      replyText: "Thanks",
      replyUpdatedAt: "2026-12-16T09:00:00Z",
    });
    expect(result.items[1]).toEqual({
      reviewId: "r-2",
      author: null,
      stars: 5,
      text: "",
      language: null,
      versionName: null,
      versionCode: null,
      device: null,
      androidVersion: null,
      thumbsUp: 0,
      updatedAt: "2026-12-16T08:00:00Z",
      replyText: null,
      replyUpdatedAt: null,
    });
    expect(result.nextCursor).toBe("next-1");
    expect(result.summary).toEqual({
      count: 2,
      avgStars: 4.5,
      unreplied: 1,
      byStar: [1, 0, 3, 4, 5],
    });
  });

  it("rejects a reviews body without an items array or summary object", async () => {
    setRespond(() => jsonResponse({ items: {}, summary: {}, sync }));
    await expect(fetchPlayReviews("t-rev", new URLSearchParams())).rejects.toMatchObject({
      status: 0,
      message: UNREADABLE,
    });

    installFetchMock();
    setRespond(() => jsonResponse({ items: [], sync }));
    await expect(fetchPlayReviews("t-rev", new URLSearchParams())).rejects.toBeInstanceOf(ApiError);
  });
});

describe("play writes", () => {
  it("posts a review reply to the encoded review path", async () => {
    const answer = { replyText: "Thanks", replyUpdatedAt: "2026-12-17T10:05:00Z" };
    setRespond(() => jsonResponse(answer));

    const result = await replyToReview("t-write", "review/with space", "Thanks");

    const [request] = sentRequests();
    expect(request.url).toBe(`${BASE}/reviews/review%2Fwith%20space/reply`);
    expect(request.method).toBe("POST");
    expect(request.headers.get("Authorization")).toBe("Bearer t-write");
    expect(request.headers.get("Content-Type")).toBe("application/json");
    expect(request.body).toEqual({ replyText: "Thanks" });
    expect(result).toEqual(answer);
  });

  it("maps a rollout change onto the production rollout endpoint", async () => {
    const answer = { changed: true, status: "inProgress", userFraction: 0.5 };
    setRespond(() => jsonResponse(answer));

    const result = await updateRollout("t-write", {
      action: "set_fraction",
      userFraction: 0.5,
      expectedVersionCode: 150,
    });

    const [request] = sentRequests();
    expect(request.url).toBe(`${BASE}/releases/production/rollout`);
    expect(request.method).toBe("POST");
    expect(request.headers.get("Authorization")).toBe("Bearer t-write");
    expect(request.headers.get("Content-Type")).toBe("application/json");
    expect(request.body).toEqual({
      action: "set_fraction",
      userFraction: 0.5,
      expectedVersionCode: 150,
    });
    expect(result).toEqual(answer);
  });

  it("posts the refresh kinds and returns the server's started and skipped lists", async () => {
    const answer: { started: SyncKind[]; skipped: SyncKind[] } = {
      started: ["tracks"],
      skipped: ["reviews"],
    };
    setRespond(() => jsonResponse(answer));

    const result = await refreshPlay("t-write", ["tracks", "reviews"]);

    const [request] = sentRequests();
    expect(request.url).toBe(`${BASE}/refresh`);
    expect(request.method).toBe("POST");
    expect(request.headers.get("Authorization")).toBe("Bearer t-write");
    expect(request.headers.get("Content-Type")).toBe("application/json");
    expect(request.body).toEqual({ kinds: ["tracks", "reviews"] });
    expect(result).toEqual(answer);
  });

  it("keeps the 30 second budget for multi-call writes", () => {
    expect(PLAY_WRITE_TIMEOUT_MS).toBe(30_000);
  });

  it("propagates write refusals and treats an empty 200 as an error", async () => {
    setRespond(() => jsonResponse({ error_code: "ROLLOUT_STALE" }, 409));
    await expect(
      updateRollout("t-write", { action: "halt", expectedVersionCode: 150 }),
    ).rejects.toMatchObject({ status: 409, errorCode: "ROLLOUT_STALE" });

    installFetchMock();
    setRespond(() => new Response("", { status: 200 }));
    await expect(replyToReview("t-write", "r-1", "Thanks")).rejects.toMatchObject({
      status: 200,
      message: UNREADABLE,
    });

    installFetchMock();
    setRespond(() => jsonResponse({ error_code: "FORBIDDEN" }, 403));
    await expect(refreshPlay("t-write", ["tracks"])).rejects.toMatchObject({
      status: 403,
      errorCode: "FORBIDDEN",
    });
  });
});
