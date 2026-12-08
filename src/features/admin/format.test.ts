import { describe, expect, it } from "bun:test";
import { dayKey, fmtDayHeading, fmtDayMonth, fmtTime, waitLabel } from "./format";

// The wait label a person reads: hours under a day, whole days after — with
// the day count floored, so 36 hours never reads as the two days it has not
// finished being.

describe("waitLabel: the day boundary and the floor", () => {
  it.each([
    [0, "<1 h"],
    [0.5, "<1 h"],
    [1, "1 h"],
    [23, "23 h"],
    [24, "1 d"],
    [25, "1 d"],
    [36, "1 d"],
    [47.9, "1 d"],
    [48, "2 d"],
    [72, "3 d"],
  ])("%s hours reads as %s", (hours, label) => {
    expect(waitLabel(hours)).toBe(label);
  });
});

describe("fmtDayMonth: the card pill's literal shape", () => {
  // Pinned literally — a formatter change must be a reviewed choice, not a
  // test that recomputes the same wrong string (BMAD review 2026-11-28).
  it("reads 2026-01-01 as 1 Jan", () => {
    expect(fmtDayMonth("2026-01-01")).toBe("1 Jan");
  });
  it("reads a mid-month day as day + short month", () => {
    expect(fmtDayMonth("2026-11-28")).toBe("28 Nov");
  });
  it("reads the raw ISO day when the date is not parseable", () => {
    expect(fmtDayMonth("not-a-date")).toBe("not-a-date");
  });
});

describe("payroll history: the day and the clock are India time", () => {
  // Pinned literally — a formatter change must be a reviewed choice. The
  // timestamps are UTC and land on the next IST day on purpose.
  it("reads 18:18Z as 11:48 pm in IST", () => {
    expect(fmtTime("2026-11-19T18:18:00Z")).toBe("11:48 pm");
  });

  it("reads 18:18Z as the IST day it falls on, not the reader's", () => {
    expect(fmtDayHeading("2026-11-19T18:18:00Z")).toBe("Thu, 19 Nov 2026");
  });

  it("files 00:30 IST under the new day, and 23:30 IST under the old one", () => {
    // 19:00Z is 20 Nov 00:30 IST; 18:00Z is 19 Nov 23:30 IST.
    expect(dayKey("2026-11-19T19:00:00Z")).toBe("2026-11-20");
    expect(dayKey("2026-11-19T18:00:00Z")).toBe("2026-11-19");
  });

  it("keeps a malformed timestamp as given rather than crashing", () => {
    expect(dayKey("not-a-date")).toBe("not-a-date");
    expect(fmtDayHeading("not-a-date")).toBe("not-a-date");
    expect(fmtTime("not-a-date")).toBe("—");
  });
});
