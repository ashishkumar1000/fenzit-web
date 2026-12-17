import { describe, expect, it } from "bun:test";
import {
  beQuery,
  filtersFromUrl,
  nextLimit,
  normaliseReply,
  REPLY_MAX,
  replyError,
  reviewsHref,
  type ReviewFilters,
} from "./reviewsQuery";

const emptyFilters: ReviewFilters = {
  stars: [],
  unreplied: false,
  versionCode: "",
  q: "",
  limit: 25,
};

describe("filtersFromUrl — user-edited URLs are cleaned, never forwarded", () => {
  it("returns the defaults when the address has no review params", () => {
    expect(filtersFromUrl(new URLSearchParams())).toEqual(emptyFilters);
  });

  it("keeps only valid 1-5 star values, splits commas, dedupes and sorts them", () => {
    const params = new URLSearchParams("stars=4,2&stars=2&stars=9&stars=x&stars=1");
    expect(filtersFromUrl(params).stars).toEqual([1, 2, 4]);
  });

  it("drops 0 and 6 but keeps the edges 1 and 5", () => {
    expect(filtersFromUrl(new URLSearchParams("stars=0,6,1,5")).stars).toEqual([1, 5]);
  });

  it("treats only unreplied=1 as waiting for a reply", () => {
    expect(filtersFromUrl(new URLSearchParams("unreplied=1")).unreplied).toBe(true);
    expect(filtersFromUrl(new URLSearchParams("unreplied=0")).unreplied).toBe(false);
    expect(filtersFromUrl(new URLSearchParams("unreplied=true")).unreplied).toBe(false);
  });

  it("keeps a positive build number of at most 9 digits and drops everything else", () => {
    expect(filtersFromUrl(new URLSearchParams("version=123456789")).versionCode).toBe("123456789");
    expect(filtersFromUrl(new URLSearchParams("version=1234567890")).versionCode).toBe("");
    expect(filtersFromUrl(new URLSearchParams("version=0")).versionCode).toBe("");
    expect(filtersFromUrl(new URLSearchParams("version=-4")).versionCode).toBe("");
    expect(filtersFromUrl(new URLSearchParams("version=abc")).versionCode).toBe("");
  });

  it("trims the search text and caps it at 100 characters", () => {
    expect(filtersFromUrl(new URLSearchParams("q=%20%20crash%20%20")).q).toBe("crash");
    expect(filtersFromUrl(new URLSearchParams({ q: "x".repeat(101) })).q).toBe("x".repeat(100));
  });

  it("accepts only the four page sizes and falls back to 25 for anything else", () => {
    for (const size of [25, 50, 75, 100]) {
      expect(filtersFromUrl(new URLSearchParams(`limit=${size}`)).limit).toBe(size);
    }
    expect(filtersFromUrl(new URLSearchParams("limit=30")).limit).toBe(25);
    expect(filtersFromUrl(new URLSearchParams("limit=abc")).limit).toBe(25);
  });
});

describe("beQuery — the reviews endpoint's own query shape", () => {
  it("sends all false fields omitted and always a limit", () => {
    const q = beQuery(emptyFilters);
    expect(q.get("stars")).toBeNull();
    expect(q.get("replied")).toBeNull();
    expect(q.get("versionCode")).toBeNull();
    expect(q.get("q")).toBeNull();
    expect(q.get("limit")).toBe("25");
  });

  it("maps every active filter to the server's names", () => {
    const q = beQuery({
      stars: [1, 4],
      unreplied: true,
      versionCode: "42",
      q: "crash",
      limit: 50,
    });
    expect(q.get("stars")).toBe("1,4");
    expect(q.get("replied")).toBe("false");
    expect(q.get("versionCode")).toBe("42");
    expect(q.get("q")).toBe("crash");
    expect(q.get("limit")).toBe("50");
  });

  it("omits the star filter when all five stars are chosen, the server default", () => {
    const q = beQuery({ ...emptyFilters, stars: [1, 2, 3, 4, 5] });
    expect(q.get("stars")).toBeNull();
  });
});

describe("reviewsHref — the page address keeps the reviews tab", () => {
  it("is just the reviews tab for the default filters", () => {
    expect(reviewsHref(emptyFilters)).toBe("?tab=reviews");
  });

  it("keeps repeated stars and the other filters, omitting the default limit", () => {
    const href = reviewsHref({
      stars: [4, 5],
      unreplied: true,
      versionCode: "42",
      q: "great app",
      limit: 50,
    });
    const params = new URLSearchParams(href.slice(1));
    expect(params.get("tab")).toBe("reviews");
    expect(params.getAll("stars")).toEqual(["4", "5"]);
    expect(params.get("unreplied")).toBe("1");
    expect(params.get("version")).toBe("42");
    expect(params.get("q")).toBe("great app");
    expect(params.get("limit")).toBe("50");
    expect(new URLSearchParams(reviewsHref(emptyFilters).slice(1)).get("limit")).toBeNull();
  });
});

describe("nextLimit", () => {
  it("steps through the page sizes and stops at the server's cap", () => {
    expect(nextLimit(25)).toBe(50);
    expect(nextLimit(50)).toBe(75);
    expect(nextLimit(75)).toBe(100);
    expect(nextLimit(100)).toBeNull();
  });
});

describe("normaliseReply", () => {
  it("turns browser CRLF/CR line breaks into newlines and trims only the edges", () => {
    expect(normaliseReply("  hi\r\nthere\rbye\n ")).toBe("hi\nthere\nbye");
  });

  it("reduces whitespace-only text to an empty string", () => {
    expect(normaliseReply(" \r\n\t ")).toBe("");
  });
});

describe("replyError", () => {
  it("requires a reply", () => {
    expect(replyError("")).toBe("Write a reply first.");
    expect(replyError("   \r\n  ")).toBe("Write a reply first.");
  });

  it("accepts exactly the maximum length and refuses one character more", () => {
    expect(replyError("a".repeat(REPLY_MAX))).toBeNull();
    expect(replyError(`  ${"a".repeat(REPLY_MAX)}  `)).toBeNull();
    expect(replyError("a".repeat(REPLY_MAX + 1))).toBe(
      "Keep the reply to 350 characters or fewer.",
    );
  });

  it("allows line breaks and ordinary unicode but refuses tabs and control characters", () => {
    expect(replyError("Line one\nLine two")).toBeNull();
    expect(replyError("Great app 😀")).toBeNull();
    expect(replyError("hi\tthere")).toBe("Use plain text only: no tabs or special characters.");
    expect(replyError("hi\u0007")).toBe("Use plain text only: no tabs or special characters.");
  });
});
