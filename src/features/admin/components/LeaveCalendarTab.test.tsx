import { afterEach, describe, expect, it } from "bun:test";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import type { HolidayRow, LeaveRow } from "../companyApi";
import type { WeeklyOffDefault } from "../holidaysMath";
import {
  approvedLeaveDaysInMonth,
  groupApprovedByDate,
  isOffDate,
  localIsoToday,
  monthLabel,
  nextWorkingDay,
  shiftDay,
  weekdayName,
} from "../leaveDateMath";
import { LeaveCalendarGrid } from "./LeaveCalendarGrid";
import { LeaveCalendarTab } from "./LeaveCalendarTab";
import { LeaveDayModal } from "./LeaveDayModal";
import { LeaveTimeline } from "./LeaveTimeline";

// The calendar tab's controls and rail, rendered directly (no loader): the
// month nav pill and view toggle, the type pills + search narrowing the
// grid, the factual pulse tiles, holidays rail and timeline groups. Every
// fixture is anchored on the viewer's real today via localIsoToday().

function leaveFixture(
  overrides: Partial<LeaveRow> & Pick<LeaveRow, "id" | "startDate" | "endDate">,
): LeaveRow {
  const { startDate, endDate, ...rest } = overrides;
  const dates = eachDate(startDate, endDate);
  return {
    startDate,
    endDate,
    employeeId: overrides.id,
    employeeName: "Asha V",
    employeeCode: "EMP-001",
    leaveTypeId: "t-earned",
    leaveTypeCode: "earned",
    leaveTypeName: "Earned Leave",
    part: "full_day",
    reason: "",
    createdAt: "2026-11-10T04:30:00.000Z",
    workingDays: dates.length,
    totalDays: dates.length,
    employeeAvatarUrl: null,
    dates: dates.map((date) => ({ date, state: "approved" })),
    status: "approved",
    ...rest,
  };
}

function eachDate(start: string, end: string): string[] {
  const days: string[] = [];
  for (let cursor = start; cursor <= end; cursor = shiftDay(cursor, 1)) days.push(cursor);
  return days;
}

function renderTab({
  weeklyOffDefaults = [] as WeeklyOffDefault[] | null,
  holidays,
}: {
  weeklyOffDefaults?: WeeklyOffDefault[] | null;
  holidays?: HolidayRow[];
} = {}) {
  const today = localIsoToday();
  const month = today.slice(0, 7);
  const futureStart = shiftDay(today, 2);
  const futureEnd = shiftDay(today, 3);
  const ongoingStart = shiftDay(today, -1);
  const holidayDate = shiftDay(today, 10);
  const holidayRows = holidays ?? [{ id: "h-1", date: holidayDate, name: "Winter Closure" }];
  const chitraStart = holidayDate;
  const chitraEnd = shiftDay(holidayDate, 1);
  const chitraWorking = eachDate(chitraStart, chitraEnd).filter(
    (date) => !isOffDate(date, weeklyOffDefaults, holidayRows),
  ).length;
  const rows: LeaveRow[] = [
    leaveFixture({
      id: "r-1",
      employeeId: "u-1",
      startDate: futureStart,
      endDate: futureEnd,
    }),
    leaveFixture({
      id: "r-2",
      employeeId: "u-2",
      employeeName: "Bunty R",
      employeeCode: "EMP-002",
      leaveTypeId: "t-sick",
      leaveTypeCode: "sick",
      leaveTypeName: "Sick Leave",
      startDate: ongoingStart,
      endDate: today,
    }),
    leaveFixture({
      id: "r-3",
      employeeId: "u-3",
      employeeName: "Chitra S",
      employeeCode: "EMP-003",
      leaveTypeId: "t-bereave",
      leaveTypeCode: "bereavement",
      leaveTypeName: "Bereavement Leave",
      startDate: chitraStart,
      endDate: chitraEnd,
      workingDays: chitraWorking,
    }),
  ];
  const expectedDays = rows.map((row) =>
    approvedLeaveDaysInMonth(row, month, weeklyOffDefaults, holidayRows),
  );
  const expectedPeople = new Set(
    rows.filter((_, index) => expectedDays[index] > 0).map((row) => row.employeeId),
  ).size;
  const expectedTotal = expectedDays.reduce((sum, days) => sum + days, 0);
  render(
    <MemoryRouter>
      <LeaveCalendarTab
        month={month}
        page={{ data: rows, nextCursor: null, hasMore: false }}
        // The timeline reads its own window — Chitra only occupies the
        // month grid here, so the timeline fixture stays the two named spans.
        upcoming={rows.filter((row) => row.id !== "r-3")}
        upcomingHasMore={false}
        holidays={holidayRows}
        weeklyOffDefaults={weeklyOffDefaults}
      />
    </MemoryRouter>,
  );
  return {
    today,
    month,
    futureStart,
    holidayDate,
    holidayRows,
    rows,
    expectedDays,
    expectedPeople,
    expectedTotal,
  };
}

describe("LeaveCalendarTab: the controls and the rail", () => {
  afterEach(cleanup);

  it("keeps the rail inside the page without adding a second complementary landmark", () => {
    renderTab();
    expect(screen.queryByRole("complementary")).toBeNull();
    expect(screen.getByRole("heading", { level: 2, name: "Monthly Pulse" })).toBeInTheDocument();
  });

  it("the grid view carries the nav pill, toggle, pills, pulse tiles and no capacity meter", () => {
    const {
      today,
      month,
      futureStart,
      holidayDate,
      rows,
      expectedDays,
      expectedPeople,
      expectedTotal,
    } = renderTab();
    expect(screen.getByRole("heading", { name: monthLabel(month) })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "This Month" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Monthly Grid", pressed: true })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Timeline", pressed: false })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "All Leaves", pressed: true })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Earned", pressed: false })).toBeInTheDocument();
    expect(screen.getByRole("searchbox", { name: "Search team member" })).toBeInTheDocument();
    const todayCell = screen.getByRole("button", { name: `${today}: Bunty R away` });
    expect(within(todayCell).getByText("1 on leave")).toBeInTheDocument();
    expect(within(todayCell).getByText("Day 2 of 2")).toBeInTheDocument();
    if (futureStart.slice(0, 7) === month) {
      expect(
        screen.getByRole("button", { name: `${futureStart}: Asha V away` }),
      ).toBeInTheDocument();
    }
    // The pulse is factual: two tiles from approved working-day rows, no
    // availability meter / working-days-free claim (removed 2026-12-20).
    const pulse = screen.getByRole("heading", { name: "Monthly Pulse" }).closest("section")!;
    expect(within(pulse).getByText("Team on leave")).toBeInTheDocument();
    expect(within(pulse).getByText("Total days out")).toBeInTheDocument();
    expect(within(pulse).getByText(String(expectedPeople))).toBeInTheDocument();
    expect(within(pulse).getByText(String(expectedTotal))).toBeInTheDocument();
    expect(
      within(pulse).getByText("Whole month — the filters above narrow the grid and timeline only."),
    ).toBeInTheDocument();
    expect(screen.queryByText(/% Available/)).toBeNull();
    expect(screen.queryByText(/working days free/)).toBeNull();
    expect(screen.queryByText(/working capacity available/)).toBeNull();
    // The breakdown splits the same approved working days per type.
    expect(
      screen.getByText(
        `Distribution across ${expectedTotal} ${expectedTotal === 1 ? "day" : "days"}`,
      ),
    ).toBeInTheDocument();
    expect(screen.getByText("100% Accounted")).toBeInTheDocument();
    for (const [index, row] of rows.entries()) {
      if (expectedDays[index] > 0 && row.leaveTypeName !== undefined) {
        expect(screen.getAllByText(row.leaveTypeName).length).toBeGreaterThan(0);
      }
    }
    // The holiday rail keeps its weekday/scope line and calendar link.
    expect(
      screen.getByText(`${weekdayName(holidayDate)} · Single Day · All Offices`),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", {
        name: `View ${holidayDate.slice(0, 4)} Holiday Calendar →`,
      }),
    ).toBeInTheDocument();
    expect(screen.getAllByText("Winter Closure").length).toBeGreaterThan(0);
  });

  it("the type pill and search narrow the grid; Clear filters stays visible while active", () => {
    const { today, futureStart } = renderTab();
    const ashaCell = `${futureStart}: Asha V away`;
    expect(screen.queryByRole("button", { name: "Clear filters" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Sick" }));
    expect(screen.getByRole("button", { name: "Sick", pressed: true })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: ashaCell })).toBeNull();
    expect(screen.getByRole("button", { name: `${today}: Bunty R away` })).toBeInTheDocument();
    // Active filter with results still offers Clear filters in the controls.
    expect(screen.getByRole("button", { name: "Clear filters" })).toBeInTheDocument();
    fireEvent.change(screen.getByRole("searchbox", { name: "Search team member" }), {
      target: { value: "Asha" },
    });
    expect(screen.getByText("No approved leave matches the filters.")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Clear filters" })).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(screen.getByRole("button", { name: "All Leaves", pressed: true })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: `${today}: Bunty R away` })).toBeInTheDocument();
    if (futureStart.slice(0, 7) === today.slice(0, 7)) {
      expect(screen.getByRole("button", { name: ashaCell })).toBeInTheDocument();
    }
  });

  it("the timeline view groups the window with honest rolling labels", () => {
    renderTab();
    fireEvent.click(screen.getByRole("button", { name: "Timeline" }));
    expect(screen.getByRole("button", { name: "Timeline", pressed: true })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Next 7 days" })).toBeInTheDocument();
    expect(screen.getByText("2 leaves scheduled")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Days 8–14" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "Later" })).toBeNull();
    const timeline = within(screen.getByLabelText("Upcoming leave timeline"));
    expect(timeline.getByText("Starts in 2 days")).toBeInTheDocument();
    // Today's Bunty ends today; the fixture has no weekly offs and no
    // holiday tomorrow, so the honest line is "Back tomorrow".
    expect(timeline.getByText("Back tomorrow")).toBeInTheDocument();
    expect(timeline.getByText("EMP-001")).toBeInTheDocument();
    expect(timeline.getByText("EMP-002")).toBeInTheDocument();
    expect(timeline.getAllByText("Approved").length).toBe(2);
    expect(timeline.getByText("Sick Leave")).toBeInTheDocument();
    fireEvent.change(screen.getByRole("searchbox", { name: "Search team member" }), {
      target: { value: "Zed" },
    });
    expect(screen.getByText("No upcoming leave matches the filters.")).toBeInTheDocument();
  });

  it("a leave ending before a weekend names the next working day — never Saturday", () => {
    render(
      <MemoryRouter>
        <LeaveTimeline
          today="2026-11-27"
          weeklyOffDefaults={null}
          holidays={[]}
          groups={{
            thisWeek: [
              leaveFixture({
                id: "r-9",
                employeeId: "u-9",
                employeeName: "Devi P",
                employeeCode: "EMP-004",
                startDate: "2026-11-23",
                endDate: "2026-11-27",
              }),
            ],
            nextWeek: [],
            later: [],
          }}
        />
      </MemoryRouter>,
    );
    expect(screen.getByText("Back on Nov 30")).toBeInTheDocument();
    expect(screen.queryByText("Back tomorrow")).toBeNull();
  });

  it("timeline Back on follows tenant Mon+Sun weekly offs", () => {
    render(
      <MemoryRouter>
        <LeaveTimeline
          today="2026-12-27"
          weeklyOffDefaults={[{ valid: "[2026-01-01,)", days: [1, 7] }]}
          holidays={[]}
          groups={{
            thisWeek: [
              leaveFixture({
                id: "r-ten",
                employeeId: "u-10",
                startDate: "2026-12-24",
                endDate: "2026-12-27",
              }),
            ],
            nextWeek: [],
            later: [],
          }}
        />
      </MemoryRouter>,
    );
    // Sunday end -> Monday is a weekly off -> Tuesday is back.
    expect(screen.getByText("Back on Dec 29")).toBeInTheDocument();
  });

  it("an empty month renders factual 0 tiles and breakdown with no meter", () => {
    render(
      <MemoryRouter>
        <LeaveCalendarTab
          month="2027-05"
          page={{ data: [], nextCursor: null, hasMore: false }}
          upcoming={[]}
          upcomingHasMore={false}
          holidays={[]}
          weeklyOffDefaults={[{ valid: "[2026-01-01,)", days: [1, 7] }]}
        />
      </MemoryRouter>,
    );
    expect(screen.getByText("No approved leave overlaps this month.")).toBeInTheDocument();
    expect(screen.getByText("Team on leave")).toBeInTheDocument();
    expect(screen.getByText("Total days out")).toBeInTheDocument();
    expect(screen.getByText("No leave overlaps this month.")).toBeInTheDocument();
    expect(screen.queryByText(/% Available/)).toBeNull();
    expect(screen.queryByText(/working days free/)).toBeNull();
    expect(screen.queryByText(/105/)).toBeNull();
  });

  it("the day dialog has a dated accessible name and live status on step/filter changes", async () => {
    const { today } = renderTab();
    const todayCell = screen.getByRole("button", { name: `${today}: Bunty R away` });
    fireEvent.click(todayCell);
    const dialog = await screen.findByRole("dialog");
    expect(dialog.getAttribute("aria-labelledby")).toBeTruthy();
    expect(dialog.getAttribute("aria-describedby")).toBeTruthy();
    expect(dialog).toHaveAccessibleName(/^Leaves on /);
    const status = within(dialog).getByRole("status");
    expect(status.getAttribute("id")).toBe(dialog.getAttribute("aria-describedby"));
    expect(status.textContent).toContain("1 team member away");
    const headingBefore = within(dialog).getByRole("heading", { level: 3 }).textContent;
    fireEvent.click(within(dialog).getByRole("button", { name: "Next day" }));
    const headingAfter = within(dialog).getByRole("heading", { level: 3 }).textContent;
    expect(headingAfter).not.toBe(headingBefore);
    expect(within(dialog).getByRole("status").textContent).toContain(headingAfter!);
    expect(within(dialog).getByRole("status").textContent).toContain("no one away");
    fireEvent.click(within(dialog).getByRole("button", { name: "Next day" }));
    expect(within(dialog).getByRole("status").textContent).toContain("1 team member away");
    // A type filter changes the live filtered count.
    fireEvent.click(within(dialog).getByRole("button", { name: "Earned (1)" }));
    expect(within(dialog).getByRole("status").textContent).toContain("1 of 1 shown");
  });

  it("a plural day and search change the modal's live status count", () => {
    const first = leaveFixture({
      id: "r-p1",
      employeeId: "u-p1",
      employeeName: "Asha V",
      startDate: "2026-12-23",
      endDate: "2026-12-23",
    });
    const second = leaveFixture({
      id: "r-p2",
      employeeId: "u-p2",
      employeeName: "Bunty R",
      employeeCode: "EMP-002",
      leaveTypeId: "t-sick",
      leaveTypeCode: "sick",
      leaveTypeName: "Sick Leave",
      startDate: "2026-12-23",
      endDate: "2026-12-23",
    });
    render(
      <LeaveDayModal
        date="2026-12-23"
        byDate={new Map([["2026-12-23", [first, second]]])}
        today="2026-12-20"
        close={() => {}}
        weeklyOffDefaults={[]}
      />,
    );
    expect(screen.getByRole("status").textContent).toContain("2 team members away");
    fireEvent.click(screen.getByRole("button", { name: "Sick (1)" }));
    expect(screen.getByRole("status").textContent).toContain("1 of 2 shown");
  });

  it("shows the half-day part in the day modal's duration line", () => {
    const first = leaveFixture({
      id: "r-half-first",
      employeeId: "u-half-first",
      employeeName: "Asha V",
      part: "first_half",
      startDate: "2026-12-23",
      endDate: "2026-12-23",
      workingDays: 1,
      totalDays: 1,
    });
    const second = leaveFixture({
      id: "r-half-second",
      employeeId: "u-half-second",
      employeeName: "Bunty R",
      employeeCode: "EMP-002",
      part: "second_half",
      startDate: "2026-12-23",
      endDate: "2026-12-23",
      workingDays: 1,
      totalDays: 1,
    });
    render(
      <LeaveDayModal
        date="2026-12-23"
        byDate={new Map([["2026-12-23", [first, second]]])}
        today="2026-12-20"
        close={() => {}}
        weeklyOffDefaults={[]}
      />,
    );
    expect(screen.getByText(/\(1 day · First half\)/)).toBeInTheDocument();
    expect(screen.getByText(/\(1 day · Second half\)/)).toBeInTheDocument();
  });

  it("uses an office-scoped holiday's scope label instead of claiming All Offices", () => {
    renderTab({
      holidays: [
        {
          id: "h-off",
          date: shiftDay(localIsoToday(), 10),
          name: "Office Day",
          scope: "offices",
        },
      ],
    });
    expect(screen.getByText(/Single Day · Selected offices/)).toBeInTheDocument();
    expect(screen.queryByText(/Single Day · All Offices/)).toBeNull();
  });
});

describe("LeaveCalendarGrid: tenant weekly-off header tint and off-day occupancy", () => {
  afterEach(cleanup);

  const gridProps = {
    month: "2026-12",
    byDate: new Map<string, LeaveRow[]>(),
    holidayNames: new Map<string, string>(),
    today: "2026-12-20",
    openDay: () => {},
  };

  it("tints the tenant's weekly-off columns (Mon+Sun) instead of hard-coded Sat/Sun", () => {
    render(
      <LeaveCalendarGrid
        {...gridProps}
        weeklyOffDefaults={[{ valid: "[2026-01-01,)", days: [1, 7] }]}
      />,
    );
    const region = screen.getByRole("region", { name: "Leave calendar, 2026-12" });
    // Header order: Sun, Mon, Tue, Wed, Thu, Fri, Sat.
    expect(region.children[0].getAttribute("data-weekend")).toBe("true");
    expect(region.children[1].getAttribute("data-weekend")).toBe("true");
    expect(region.children[6].getAttribute("data-weekend")).toBeNull();
  });

  it("falls back to Sat/Sun when overview is null and tints nothing when weekly offs are []", () => {
    const view = render(<LeaveCalendarGrid {...gridProps} weeklyOffDefaults={null} />);
    let region = screen.getByRole("region", { name: "Leave calendar, 2026-12" });
    expect(region.children[0].getAttribute("data-weekend")).toBe("true");
    expect(region.children[6].getAttribute("data-weekend")).toBe("true");
    expect(region.children[1].getAttribute("data-weekend")).toBeNull();
    view.rerender(<LeaveCalendarGrid {...gridProps} weeklyOffDefaults={[]} />);
    region = screen.getByRole("region", { name: "Leave calendar, 2026-12" });
    for (const child of Array.from(region.children).slice(0, 7)) {
      expect(child.getAttribute("data-weekend")).toBeNull();
    }
  });

  it("does not tint a weekday header when the weekly-off rule changes mid-month", () => {
    render(
      <LeaveCalendarGrid
        {...gridProps}
        weeklyOffDefaults={[
          { valid: "[2026-12-01,2026-12-15)", days: [1] },
          { valid: "[2026-12-15,)", days: [7] },
        ]}
      />,
    );
    const region = screen.getByRole("region", { name: "Leave calendar, 2026-12" });
    for (const child of Array.from(region.children).slice(0, 7)) {
      expect(child.getAttribute("data-weekend")).toBeNull();
    }
  });

  it("omits leave occupancy on an all-scope holiday but keeps office-scoped holidays normal", () => {
    const weeklyOffs = [{ valid: "[2026-01-01,)", days: [1, 7] }];
    const row = leaveFixture({
      id: "r-holiday",
      employeeId: "u-holiday",
      startDate: "2026-12-25",
      endDate: "2026-12-26",
      dates: [
        { date: "2026-12-25", state: "approved" },
        { date: "2026-12-26", state: "approved" },
      ],
    });
    const allScope = groupApprovedByDate([row], weeklyOffs, [{ date: "2026-12-25", scope: "all" }]);
    expect([...allScope.keys()]).toEqual(["2026-12-26"]);
    const officeScope = groupApprovedByDate([row], weeklyOffs, [
      { date: "2026-12-25", scope: "offices" },
    ]);
    expect([...officeScope.keys()]).toEqual(["2026-12-25", "2026-12-26"]);

    const { unmount } = render(
      <LeaveCalendarGrid
        month="2026-12"
        byDate={allScope}
        holidayNames={new Map([["2026-12-25", "Christmas"]])}
        weeklyOffDefaults={weeklyOffs}
        today="2026-12-20"
        openDay={() => {}}
      />,
    );
    expect(screen.getByText("Office Closed")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^2026-12-25: .* away/ })).toBeNull();
    expect(screen.getByRole("button", { name: "2026-12-26: Asha V away" })).toBeInTheDocument();
    unmount();

    render(
      <LeaveCalendarGrid
        month="2026-12"
        byDate={officeScope}
        holidayNames={new Map()}
        weeklyOffDefaults={weeklyOffs}
        today="2026-12-20"
        openDay={() => {}}
      />,
    );
    expect(screen.getByRole("button", { name: "2026-12-25: Asha V away" })).toBeInTheDocument();
  });
});

describe("Leave date math: working calendar", () => {
  it("nextWorkingDay skips tenant weekly-offs and all-scope holidays", () => {
    const weeklyOffs = [{ valid: "[2026-01-01,)", days: [1, 7] }];
    // Sunday 2026-12-27 -> Monday off -> Tuesday 29 Dec.
    expect(nextWorkingDay("2026-12-27", weeklyOffs, [])).toBe("2026-12-29");
    // Friday 2026-12-25 -> Saturday is working under Mon+Sun; a holiday
    // on Saturday pushes to Tuesday? No: Sunday/Mon off -> Tuesday 29.
    expect(nextWorkingDay("2026-12-25", weeklyOffs, [{ date: "2026-12-26", scope: "all" }])).toBe(
      "2026-12-29",
    );
    // Office-scoped holiday is not assumed to close the whole company.
    expect(
      nextWorkingDay("2026-12-25", weeklyOffs, [{ date: "2026-12-26", scope: "offices" }]),
    ).toBe("2026-12-26");
  });

  it("nextWorkingDay degrades to Sat/Sun when overview is null and finds no day when blocked", () => {
    expect(nextWorkingDay("2026-11-20", null)).toBe("2026-11-23");
    expect(nextWorkingDay("2026-11-20", [])).toBe("2026-11-21");
    expect(
      nextWorkingDay("2026-12-01", [{ valid: "[2026-01-01,)", days: [1, 2, 3, 4, 5, 6, 7] }]),
    ).toBeNull();
  });

  it("renders unavailable return/back copy when no working day can be found", () => {
    const blocked = [{ valid: "[2026-01-01,)", days: [1, 2, 3, 4, 5, 6, 7] }];
    const row = leaveFixture({
      id: "r-blocked",
      employeeId: "u-blocked",
      startDate: "2026-12-20",
      endDate: "2026-12-20",
      dates: [{ date: "2026-12-20", state: "approved" }],
    });
    render(
      <MemoryRouter>
        <LeaveTimeline
          today="2026-12-20"
          weeklyOffDefaults={blocked}
          holidays={[]}
          groups={{ thisWeek: [row], nextWeek: [], later: [] }}
        />
      </MemoryRouter>,
    );
    expect(screen.getByText("Back date unavailable")).toBeInTheDocument();
    cleanup();
    render(
      <LeaveDayModal
        date="2026-12-20"
        byDate={new Map([["2026-12-20", [row]]])}
        today="2026-12-20"
        weeklyOffDefaults={blocked}
        close={() => {}}
      />,
    );
    expect(screen.getByText("Return date unavailable")).toBeInTheDocument();
  });
});
