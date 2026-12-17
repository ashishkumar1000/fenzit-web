import { describe, expect, it } from "bun:test";
import { leaveDays, nextWorkingDay, shortRange } from "./leaveDateMath";

describe("leaveDays", () => {
  it("counts a full-day request as its working days", () => {
    expect(leaveDays({ part: "full_day", workingDays: 4 })).toBe(4);
  });

  it("halves a first-half request", () => {
    expect(leaveDays({ part: "first_half", workingDays: 1 })).toBe(0.5);
  });

  it("halves a second-half request", () => {
    expect(leaveDays({ part: "second_half", workingDays: 1 })).toBe(0.5);
  });

  it("treats a legacy empty part as a full day", () => {
    expect(leaveDays({ part: "", workingDays: 3 })).toBe(3);
  });
});

describe("leave date spans", () => {
  it("prints a same-month span compactly and a cross-month span with the month name", () => {
    expect(shortRange("2026-11-17", "2026-11-20")).toBe("17–20 Nov");
    expect(shortRange("2026-11-28", "2026-12-02")).toBe("28 Nov – 2 Dec");
  });

  it("returns the next weekday, skipping a weekend", () => {
    expect(nextWorkingDay("2026-11-20")).toBe("2026-11-23");
  });
});
