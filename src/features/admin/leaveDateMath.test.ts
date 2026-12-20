import { describe, expect, it } from "bun:test";
import type { LeaveRow } from "./companyApi";
import type { WeeklyOffDefault } from "./holidaysMath";
import {
  approvedLeaveDaysInMonth,
  approvedWorkingDates,
  dayNumberOf,
  groupApprovedByDate,
  leaveDays,
  leaveReturnDate,
  nextWorkingDay,
  shortRange,
} from "./leaveDateMath";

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

  it("nextWorkingDay skips tenant Mon+Sun weekly-offs and all-scope holidays", () => {
    const weeklyOffs: WeeklyOffDefault[] = [{ valid: "[2026-01-01,)", days: [1, 7] }];
    expect(nextWorkingDay("2026-12-27", weeklyOffs)).toBe("2026-12-29");
    expect(nextWorkingDay("2026-12-25", weeklyOffs, [{ date: "2026-12-26", scope: "all" }])).toBe(
      "2026-12-29",
    );
    expect(
      nextWorkingDay("2026-12-25", weeklyOffs, [{ date: "2026-12-26", scope: "offices" }]),
    ).toBe("2026-12-26");
  });

  it("nextWorkingDay distinguishes unavailable overview (null) from no weekly-offs ([])", () => {
    expect(nextWorkingDay("2026-11-20", null)).toBe("2026-11-23");
    expect(nextWorkingDay("2026-11-20", [])).toBe("2026-11-21");
    expect(
      nextWorkingDay("2026-12-01", [{ valid: "[2026-01-01,)", days: [1, 2, 3, 4, 5, 6, 7] }]),
    ).toBeNull();
  });
});

function leaveRow(overrides: Partial<LeaveRow> & Pick<LeaveRow, "id">): LeaveRow {
  return {
    employeeId: `u-${overrides.id}`,
    employeeName: "Asha V",
    employeeCode: "EMP-001",
    startDate: "2026-12-18",
    endDate: "2026-12-18",
    part: "full_day",
    reason: "",
    createdAt: "2026-11-10T12:00:00.000Z",
    status: "approved",
    workingDays: 1,
    totalDays: 1,
    dates: [{ date: "2026-12-18", state: "approved" }],
    ...overrides,
  };
}

describe("approvedLeaveDaysInMonth and working-day occupancy", () => {
  const weeklyOffs: WeeklyOffDefault[] = [{ valid: "[2026-01-01,)", days: [1, 7] }];

  it("uses the backend-authoritative workingDays for a full-span approved request", () => {
    const row = leaveRow({
      id: "full",
      startDate: "2026-12-18",
      endDate: "2026-12-21",
      workingDays: 2,
      totalDays: 4,
      dates: [
        { date: "2026-12-18", state: "approved" },
        { date: "2026-12-19", state: "approved" },
        { date: "2026-12-20", state: "approved" },
        { date: "2026-12-21", state: "approved" },
      ],
    });
    expect(approvedLeaveDaysInMonth(row, "2026-12", weeklyOffs)).toBe(2);
  });

  it("counts only remaining approved working days on a partially revoked request", () => {
    const row = leaveRow({
      id: "partial",
      startDate: "2026-12-18",
      endDate: "2026-12-21",
      workingDays: 2,
      totalDays: 4,
      dates: [
        { date: "2026-12-18", state: "approved" },
        { date: "2026-12-19", state: "revoked" },
        { date: "2026-12-20", state: "approved" },
        { date: "2026-12-21", state: "approved" },
      ],
    });
    // 18th (Fri) approved working; 19th revoked; 20th Sun off; 21st Mon off.
    expect(approvedLeaveDaysInMonth(row, "2026-12", weeklyOffs)).toBe(1);
  });

  it("weights half-days at 0.5 and clips month-spanning rows", () => {
    const half = leaveRow({
      id: "half",
      part: "first_half",
      dates: [{ date: "2026-12-22", state: "approved" }],
    });
    expect(approvedLeaveDaysInMonth(half, "2026-12", weeklyOffs)).toBe(0.5);
    const crossing = leaveRow({
      id: "cross",
      startDate: "2026-11-30",
      endDate: "2026-12-01",
      dates: [
        { date: "2026-11-30", state: "approved" },
        { date: "2026-12-01", state: "approved" },
      ],
    });
    expect(approvedLeaveDaysInMonth(crossing, "2026-12", weeklyOffs)).toBe(1);
  });

  it("falls back deterministically for legacy rows with empty dates[]", () => {
    const full = leaveRow({
      id: "legacy",
      startDate: "2026-12-22",
      endDate: "2026-12-22",
      workingDays: 1,
      totalDays: 1,
      dates: [],
    });
    expect(approvedLeaveDaysInMonth(full, "2026-12", weeklyOffs)).toBe(1);
    const clipped = leaveRow({
      id: "legacy-cross",
      startDate: "2026-11-30",
      endDate: "2026-12-03",
      workingDays: 4,
      totalDays: 4,
      dates: [],
    });
    // Dec 1 (Tue) working; Dec 2 all-scope holiday skipped; Dec 3 (Thu)
    // working; Nov 30 is outside the month; weekend not involved.
    expect(
      approvedLeaveDaysInMonth(clipped, "2026-12", weeklyOffs, [
        { date: "2026-12-02", scope: "all" },
      ]),
    ).toBe(2);
    // An office-scoped holiday is not treated as a company-wide closure.
    expect(
      approvedLeaveDaysInMonth(clipped, "2026-12", weeklyOffs, [
        { date: "2026-12-02", scope: "offices" },
      ]),
    ).toBe(3);
    const unapproved = leaveRow({
      id: "legacy-pending",
      status: "pending",
      startDate: "2026-12-22",
      endDate: "2026-12-22",
      dates: [],
    });
    expect(approvedWorkingDates(unapproved, weeklyOffs)).toEqual([]);
    expect(approvedLeaveDaysInMonth(unapproved, "2026-12", weeklyOffs)).toBe(0);
  });

  it("excludes all-scope holidays but keeps office-scoped holidays on partial rows", () => {
    const partial = leaveRow({
      id: "partial-holiday",
      startDate: "2026-12-18",
      endDate: "2026-12-23",
      workingDays: 4,
      totalDays: 6,
      dates: [
        { date: "2026-12-18", state: "approved" },
        { date: "2026-12-19", state: "approved" },
        { date: "2026-12-20", state: "approved" },
        { date: "2026-12-21", state: "approved" },
        { date: "2026-12-22", state: "approved" },
        { date: "2026-12-23", state: "revoked" },
      ],
    });
    // Fri 18, Sat 19, Sun 20 off, Mon 21 off, Tue 22 holiday -> 2 working.
    expect(
      approvedLeaveDaysInMonth(partial, "2026-12", weeklyOffs, [
        { date: "2026-12-22", scope: "all" },
      ]),
    ).toBe(2);
    expect(
      approvedLeaveDaysInMonth(partial, "2026-12", weeklyOffs, [
        { date: "2026-12-22", scope: "offices" },
      ]),
    ).toBe(3);
  });

  it("derives return dates from approved working dates, including half-days and revoked tails", () => {
    const full = leaveRow({
      id: "return-full",
      startDate: "2026-12-18",
      endDate: "2026-12-21",
      workingDays: 2,
      totalDays: 4,
      dates: [
        { date: "2026-12-18", state: "approved" },
        { date: "2026-12-19", state: "approved" },
        { date: "2026-12-20", state: "approved" },
        { date: "2026-12-21", state: "approved" },
      ],
    });
    // Last approved working day Sat 19; Sun/Mon off -> Tuesday 22? Dec 22
    // Tue is a working day -> return Dec 22.
    expect(leaveReturnDate(full, weeklyOffs)).toBe("2026-12-22");
    const partial = leaveRow({
      id: "return-partial",
      startDate: "2026-12-17",
      endDate: "2026-12-21",
      workingDays: 3,
      totalDays: 5,
      dates: [
        { date: "2026-12-17", state: "approved" },
        { date: "2026-12-18", state: "approved" },
        { date: "2026-12-19", state: "revoked" },
        { date: "2026-12-20", state: "revoked" },
        { date: "2026-12-21", state: "revoked" },
      ],
    });
    // Tail revoked; last approved working day Fri 18 -> Sat 19 working.
    expect(leaveReturnDate(partial, weeklyOffs)).toBe("2026-12-19");
    const firstHalf = leaveRow({
      id: "return-half",
      startDate: "2026-12-22",
      endDate: "2026-12-22",
      part: "first_half",
      workingDays: 1,
      totalDays: 1,
      dates: [{ date: "2026-12-22", state: "approved" }],
    });
    expect(leaveReturnDate(firstHalf, weeklyOffs)).toBe("2026-12-22");
    const blocked = leaveRow({
      id: "return-blocked",
      startDate: "2026-12-22",
      endDate: "2026-12-22",
      dates: [{ date: "2026-12-22", state: "approved" }],
    });
    expect(
      leaveReturnDate(blocked, [{ valid: "[2026-01-01,)", days: [1, 2, 3, 4, 5, 6, 7] }]),
    ).toBeNull();
  });

  it("grid occupancy and day numbering exclude off days and revoked dates", () => {
    const row = leaveRow({
      id: "grid",
      startDate: "2026-12-18",
      endDate: "2026-12-21",
      workingDays: 2,
      totalDays: 4,
      dates: [
        { date: "2026-12-18", state: "approved" },
        { date: "2026-12-19", state: "revoked" },
        { date: "2026-12-20", state: "approved" },
        { date: "2026-12-21", state: "approved" },
      ],
    });
    const byDate = groupApprovedByDate([row], weeklyOffs);
    expect([...byDate.keys()]).toEqual(["2026-12-18"]);
    expect(dayNumberOf(row, "2026-12-18", weeklyOffs)).toBe(1);
    expect(dayNumberOf(row, "2026-12-19", weeklyOffs)).toBe(0);
    expect(dayNumberOf(row, "2026-12-20", weeklyOffs)).toBe(0);
    const middleRevoked = leaveRow({
      id: "grid-revoked-middle",
      startDate: "2026-12-17",
      endDate: "2026-12-19",
      workingDays: 3,
      totalDays: 3,
      dates: [
        { date: "2026-12-17", state: "approved" },
        { date: "2026-12-18", state: "revoked" },
        { date: "2026-12-19", state: "approved" },
      ],
    });
    expect(dayNumberOf(middleRevoked, "2026-12-19", weeklyOffs)).toBe(2);
  });
});
