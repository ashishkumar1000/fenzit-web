import { describe, expect, it } from "bun:test";
import { fileURLToPath } from "node:url";
import {
  dayKey,
  fmtDateRange,
  fmtDay,
  fmtDayHeading,
  fmtDayLong,
  fmtDayMonth,
  fmtDayWithWeekday,
  fmtTime,
  fmtWhen,
  istEndOfLastMonth,
  istFirstOfMonth,
  waitLabel,
} from "./format";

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

  it("rejects shape-only calendar days instead of letting Date roll them over", () => {
    expect(fmtDay("2026-02-30")).toBe("2026-02-30");
    expect(fmtDayMonth("2026-02-30")).toBe("2026-02-30");
    expect(fmtDayWithWeekday("2026-02-30")).toBe("2026-02-30");
    expect(fmtDayLong("2026-02-30")).toBe("2026-02-30");
  });

  it("formats a real calendar day in UTC so the reader's timezone cannot shift it", () => {
    expect(fmtDay("2026-03-01")).toBe("1 Mar 2026");
    expect(fmtDayWithWeekday("2026-11-23")).toBe("Mon, 23 Nov 2026");
    expect(fmtDayLong("2026-11-18")).toBe("Wednesday, 18 Nov 2026");
  });
});

describe("fmtWhen: timestamps read in India time", () => {
  it("renders a UTC instant on the IST clock", () => {
    // 01:25Z is 06:55 IST.
    expect(fmtWhen("2026-12-21T01:25:00Z")).toMatch(/^21 Dec(?:,| at) 6:55 (am|AM)$/);
    expect(fmtWhen(null)).toBe("—");
    expect(fmtWhen("not-a-date")).toBe("—");
  });

  it("keeps UTC days and IST timestamps in a negative-offset browser timezone", () => {
    const formatPath = fileURLToPath(new URL("./format.ts", import.meta.url));
    const script = `import { fmtDay, fmtDayMonth, fmtDayWithWeekday, fmtDayLong, fmtWhen } from ${JSON.stringify(formatPath)}; console.log(JSON.stringify([fmtDay("2026-03-01"), fmtDayMonth("2026-03-01"), fmtDayWithWeekday("2026-11-23"), fmtDayLong("2026-11-18"), fmtWhen("2026-12-21T01:25:00Z")]));`;
    const result = Bun.spawnSync([process.execPath, "-e", script], {
      env: { ...process.env, TZ: "America/Los_Angeles" },
      stdout: "pipe",
      stderr: "pipe",
    });
    expect(result.exitCode).toBe(0);
    const output = JSON.parse(result.stdout.toString().trim()) as string[];
    expect(output.slice(0, 4)).toEqual([
      "1 Mar 2026",
      "1 Mar",
      "Mon, 23 Nov 2026",
      "Wednesday, 18 Nov 2026",
    ]);
    expect(output[4]).toMatch(/^21 Dec(?:,| at) 6:55 (am|AM)$/);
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

describe("istEndOfLastMonth: the day before the current IST month starts", () => {
  it("is exactly one day before the first of this month", () => {
    const first = new Date(`${istFirstOfMonth()}T00:00:00Z`);
    const end = new Date(`${istEndOfLastMonth()}T00:00:00Z`);
    expect(first.getTime() - end.getTime()).toBe(86_400_000);
    expect(istEndOfLastMonth()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

describe("fmtDateRange: Postgres daterange text as readable days", () => {
  it("returns an em dash for null or an empty range", () => {
    expect(fmtDateRange(null)).toBe("—");
    expect(fmtDateRange("{}")).toBe("—");
    expect(fmtDateRange("[]")).toBe("—");
  });

  it("reads a single-day range, trimming brackets and spaces", () => {
    expect(fmtDateRange("{2026-10-23}")).toBe("23 Oct 2026");
    expect(fmtDateRange("[ 2026-10-23 ]")).toBe("23 Oct 2026");
  });

  it("reads a two-day range joined with an en dash", () => {
    expect(fmtDateRange("{2026-10-23,2026-10-25}")).toBe("23 Oct 2026 – 25 Oct 2026");
    expect(fmtDateRange("[2026-10-23, 2026-10-25]")).toBe("23 Oct 2026 – 25 Oct 2026");
  });
});
