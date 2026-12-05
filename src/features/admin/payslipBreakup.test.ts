import { describe, expect, it } from "bun:test";
import { breakupRow, buildBreakup, groupBreakup } from "./payslipBreakup";

const day = (workDate: string, status: string, extra = {}) => ({
  workDate,
  status,
  holidayName: null,
  leaveCredit: 0,
  ...extra,
});

describe("payslip breakup rows", () => {
  it("marks a day before joining as not payable, whatever its status", () => {
    const r = breakupRow(day("2026-11-03", "absent"), "2026-11-08");
    expect(r).toMatchObject({
      what: "Before joining",
      counts: "Not payable",
      lop: false,
    });
  });

  it("deducts only absent days", () => {
    expect(breakupRow(day("2026-11-12", "absent"), null).lop).toBe(true);
    for (const s of ["weekly_off", "holiday", "present", "half_day", "leave", "not_tracked"]) {
      expect(breakupRow(day("2026-11-13", s), null).lop).toBe(false);
    }
  });

  it("names the holiday and flags pre-tracking days as pending correction", () => {
    expect(
      breakupRow(day("2026-11-24", "holiday", { holidayName: "Guru Nanak Jayanti" }), null).what,
    ).toBe("Holiday: Guru Nanak Jayanti");
    expect(breakupRow(day("2026-11-09", "not_tracked"), null).counts).toBe(
      "Paid, pending correction",
    );
  });

  it("does not call an unpaid leave day paid", () => {
    expect(breakupRow(day("2026-11-30", "leave", { leaveCredit: 1 }), null).counts).toBe(
      "Paid leave",
    );
    expect(breakupRow(day("2026-11-30", "leave", { leaveCredit: 0 }), null).counts).toBe(
      "Deducted if the leave is unpaid",
    );
  });

  it("counts table LOP days next to the slip's, so a mismatch can be shown", () => {
    const b = buildBreakup(
      "2026-11",
      8,
      [day("a", "absent"), day("b", "absent"), day("c", "present")],
      null,
    );
    expect(b.tableLopDays).toBe(2);
    expect(b.slipLopDays).toBe(8);
  });

  it("labels every other status and counts the joining day itself", () => {
    expect(breakupRow(day("2026-11-08", "absent"), "2026-11-08").lop).toBe(true);
    expect(breakupRow(day("d", "half_day_leave"), null)).toMatchObject({
      what: "Half-day leave",
      counts: "Deducted if the leave is unpaid",
    });
    expect(breakupRow(day("d", "worked_on_holiday"), null).counts).toBe("Paid");
    expect(breakupRow(day("d", "checkout_missing"), null)).toMatchObject({
      counts: "Paid, pending correction",
      lop: false,
    });
    expect(breakupRow(day("d", "something_new"), null)).toMatchObject({
      what: "Not yet recorded",
      lop: false,
    });
  });
});

describe("payslip breakup groups", () => {
  const rowsFor = (from: number, to: number, status: string) =>
    Array.from({ length: to - from + 1 }, (_, i) =>
      breakupRow(day(`2026-11-${String(from + i).padStart(2, "0")}`, status), null),
    );

  it("folds a run of the same day type into one dated line", () => {
    const groups = groupBreakup([...rowsFor(16, 20, "absent"), ...rowsFor(21, 22, "weekly_off")]);
    expect(groups).toEqual([
      {
        dates: "16–20 Nov",
        days: "Mon–Fri",
        what: "Absent, no check-in",
        counts: "Loss of pay (5 days deducted)",
        lop: true,
      },
      { dates: "21–22 Nov", days: "Sat–Sun", what: "Weekly off", counts: "Paid", lop: false },
    ]);
  });

  it("keeps a single day single, and splits runs that are not next to each other", () => {
    const groups = groupBreakup([...rowsFor(12, 12, "absent"), ...rowsFor(14, 14, "absent")]);
    expect(groups.map((g) => [g.dates, g.counts])).toEqual([
      ["12 Nov", "Loss of pay (1 day deducted)"],
      ["14 Nov", "Loss of pay (1 day deducted)"],
    ]);
  });

  it("names both months when a run crosses a month edge, and handles no rows", () => {
    const rows = [
      breakupRow(day("2026-10-31", "weekly_off"), null),
      breakupRow(day("2026-11-01", "weekly_off"), null),
    ];
    expect(groupBreakup(rows)[0].dates).toBe("31 Oct–1 Nov");
    expect(groupBreakup([])).toEqual([]);
  });
});
