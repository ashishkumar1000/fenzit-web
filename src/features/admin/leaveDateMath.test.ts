import { describe, expect, it } from "bun:test";
import { leaveDays } from "./leaveDateMath";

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
