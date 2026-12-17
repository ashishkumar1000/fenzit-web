import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import {
  clearApiBase,
  installFetchMock,
  jsonResponse,
  restoreFetchMock,
  sentRequests,
  setRespond,
  useApiBase,
} from "../../../testing/fetchMock";
import { playActions } from "./playActions";

const BASE = "https://api.test.example/api/v1/admin/play";
const ALL_KINDS = ["tracks", "listing", "vitals", "issues", "anomalies", "reviews"];

beforeAll(() => useApiBase());
afterAll(() => clearApiBase());
beforeEach(() => installFetchMock());
afterEach(() => restoreFetchMock());

function form(fields: Record<string, string>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) data.set(name, value);
  return data;
}

const refusal = (status: number, errorCode?: string) =>
  jsonResponse(errorCode === undefined ? {} : { error_code: errorCode }, status);

const reply = (text = "Hi") =>
  playActions("t-staff", "reply", form({ reviewId: "r1", replyText: text }));

describe("playActions — reply", () => {
  it("sends the normalised reply text and confirms the review id", async () => {
    setRespond(() =>
      jsonResponse({ replyText: "Thanks\nfor the note", replyUpdatedAt: "2026-12-17T10:00:00Z" }),
    );

    const result = await playActions(
      "t-staff",
      "reply",
      form({ reviewId: "rev-9", replyText: "  Thanks\r\nfor the note  " }),
    );

    expect(result).toEqual({ kind: "reply", state: "sent", reviewId: "rev-9" });
    const [request] = sentRequests();
    expect(request.url).toBe(`${BASE}/reviews/rev-9/reply`);
    expect(request.method).toBe("POST");
    expect(request.headers.get("Authorization")).toBe("Bearer t-staff");
    expect(request.body).toEqual({ replyText: "Thanks\nfor the note" });
  });

  it("accepts a reply at exactly 350 characters", async () => {
    setRespond(() => jsonResponse({ replyText: "x", replyUpdatedAt: "2026-12-17T10:00:00Z" }));
    const text = "a".repeat(350);

    const result = await playActions("t-staff", "reply", form({ reviewId: "r1", replyText: text }));

    expect(result).toEqual({ kind: "reply", state: "sent", reviewId: "r1" });
    expect(sentRequests()[0].body).toEqual({ replyText: text });
  });

  it("refuses a missing review, empty reply, overlong reply and control characters", async () => {
    const cases: Array<[Record<string, string>, string]> = [
      [{ replyText: "Hello" }, "This review could not be found."],
      [{ reviewId: "rev-1", replyText: "   " }, "Write a reply first."],
      [
        { reviewId: "rev-1", replyText: "a".repeat(351) },
        "Keep the reply to 350 characters or fewer.",
      ],
      [
        { reviewId: "rev-1", replyText: "Hi\tthere" },
        "Use plain text only: no tabs or special characters.",
      ],
    ];
    for (const [fields, message] of cases) {
      expect(await playActions("t-staff", "reply", form(fields))).toEqual({
        kind: "reply",
        state: "error",
        reviewId: fields.reviewId ?? "",
        message,
      });
    }
    expect(sentRequests()).toHaveLength(0);
  });

  it("explains a timeout, an old review and a Play failure by code and status", async () => {
    setRespond(() => {
      throw new TypeError("offline");
    });
    expect(await reply()).toEqual({
      kind: "reply",
      state: "error",
      reviewId: "r1",
      message:
        "Google Play took too long to answer. Refresh the list to see if the reply was saved.",
    });

    setRespond(() => refusal(404));
    expect(await reply()).toEqual({
      kind: "reply",
      state: "error",
      reviewId: "r1",
      message:
        "Google no longer takes replies to this review. It is probably too old to answer now.",
    });

    setRespond(() => refusal(409, "PLAY_UPSTREAM_ERROR"));
    expect(await reply()).toEqual({
      kind: "reply",
      state: "error",
      reviewId: "r1",
      message: "Google Play is busy with another change. Try again in a minute.",
    });

    setRespond(() => refusal(422, "PLAY_UPSTREAM_ERROR"));
    expect(await reply()).toEqual({
      kind: "reply",
      state: "error",
      reviewId: "r1",
      message: "Google Play refused this change. Check the release in Play Console.",
    });

    setRespond(() => refusal(502, "PLAY_UPSTREAM_ERROR"));
    expect(await reply()).toEqual({
      kind: "reply",
      state: "error",
      reviewId: "r1",
      message:
        "Can't reach Google Play right now, or the Play account lacks permission. Try again in a minute.",
    });

    setRespond(() => refusal(429, "RATE_LIMITED"));
    expect(await reply()).toEqual({
      kind: "reply",
      state: "error",
      reviewId: "r1",
      message: "You have tried too many times. Please wait a few minutes and try again.",
    });
  });

  it("rethrows 401 and 403 so the page can sign out or show the forbidden view", async () => {
    for (const status of [401, 403]) {
      setRespond(() => refusal(status, status === 401 ? "UNAUTHORIZED" : "FORBIDDEN"));
      await expect(reply()).rejects.toMatchObject({ status });
    }
  });
});

describe("playActions — refresh", () => {
  it("forwards only known kinds and returns started and skipped lists", async () => {
    setRespond(() => jsonResponse({ started: ["tracks"], skipped: ["reviews"] }));

    const result = await playActions(
      "t-staff",
      "refresh",
      form({ kinds: "tracks,reviews,unknown,,listing" }),
    );

    expect(result).toEqual({
      kind: "refresh",
      state: "started",
      started: ["tracks"],
      skipped: ["reviews"],
    });
    const [request] = sentRequests();
    expect(request.url).toBe(`${BASE}/refresh`);
    expect(request.method).toBe("POST");
    expect(request.headers.get("Authorization")).toBe("Bearer t-staff");
    expect(request.body).toEqual({ kinds: ["tracks", "reviews", "listing"] });
  });

  it("asks for every kind when none were named and tolerates missing response lists", async () => {
    setRespond(() => jsonResponse({}));

    const empty = await playActions("t-staff", "refresh", form({ kinds: "" }));
    const unknownOnly = await playActions("t-staff", "refresh", form({ kinds: "bogus" }));

    expect(empty).toEqual({ kind: "refresh", state: "started", started: [], skipped: [] });
    expect(unknownOnly).toEqual({ kind: "refresh", state: "started", started: [], skipped: [] });
    expect(sentRequests()[0].body).toEqual({ kinds: ALL_KINDS });
    expect(sentRequests()[1].body).toEqual({ kinds: ALL_KINDS });
  });

  it("maps a refresh failure to readable copy and rethrows auth refusals", async () => {
    setRespond(() => refusal(500, "INTERNAL"));
    expect(await playActions("t-staff", "refresh", form({ kinds: "tracks" }))).toEqual({
      kind: "refresh",
      state: "error",
      message: "Something went wrong. Please try again in a few moments.",
    });

    setRespond(() => refusal(429, "RATE_LIMITED"));
    expect(await playActions("t-staff", "refresh", form({ kinds: "tracks" }))).toEqual({
      kind: "refresh",
      state: "error",
      message: "You have tried too many times. Please wait a few minutes and try again.",
    });

    for (const status of [401, 403]) {
      setRespond(() => refusal(status));
      await expect(
        playActions("t-staff", "refresh", form({ kinds: "tracks" })),
      ).rejects.toMatchObject({ status });
    }
  });
});
