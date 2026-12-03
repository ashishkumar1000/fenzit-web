import { describe, expect, it } from "bun:test";
import { DIVISOR_WORDS, fmtMonthHead, fmtNextMonth } from "./payrollFormat";

// Month labels and the divisor words (28-5): the console reads months from the
// backend's YYYY-MM text and must never turn a malformed value into a
// plausible-looking distant date.

describe("fmtMonthHead", () => {
  it("reads a real month in words", () => {
    expect(fmtMonthHead("2026-11")).toBe("November 2026");
    expect(fmtMonthHead("2026-01")).toBe("January 2026");
  });

  it.each(["2026-13", "2026-00", "2026-1", "November 2026", ""])(
    "passes a malformed value through unchanged (%s)",
    (month) => {
      expect(fmtMonthHead(month)).toBe(month);
    },
  );
});

describe("fmtNextMonth", () => {
  it("moves to the next month, rolling the year", () => {
    expect(fmtNextMonth("2026-11")).toBe("December 2026");
    expect(fmtNextMonth("2026-12")).toBe("January 2027");
  });

  it.each(["2026-13", "2026-99", "2026-0", "abc", ""])(
    "passes a malformed value through unchanged (%s)",
    (month) => {
      expect(fmtNextMonth(month)).toBe(month);
    },
  );
});

describe("DIVISOR_WORDS", () => {
  it("has one row per convention the backend can answer", () => {
    expect(Object.keys(DIVISOR_WORDS).sort()).toEqual(["calendar", "fixed-26", "fixed-30"]);
    expect(DIVISOR_WORDS["fixed-26"].radio).toBe("26 days (default)");
    expect(DIVISOR_WORDS.calendar.short).toBe("Actual days in the month");
  });
});
