import { describe, expect, it } from "bun:test";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import type { ReactElement } from "react";
import type { HolidayRow, LeaveRow, LeaveSummary, Page } from "../companyApi";
import { LeaveCalendarTab } from "./LeaveCalendarTab";
import { LeaveTimeline, groupUpcoming } from "./LeaveTimeline";
import { LeaveBreakdownCard } from "./LeaveBreakdownCard";

function row(
  overrides: Partial<LeaveRow> & Pick<LeaveRow, "id" | "startDate" | "endDate">,
): LeaveRow {
  return {
    employeeId: `u-${overrides.id}`,
    employeeName: "Asha V",
    employeeCode: "EMP-001",
    part: "full_day",
    reason: "",
    createdAt: "2026-11-10T12:00:00.000Z",
    status: "pending",
    workingDays: 1,
    totalDays: 1,
    dates: [{ date: overrides.startDate, state: "approved" }],
    ...overrides,
  };
}

function renderRoute(ui: ReactElement) {
  const router = createMemoryRouter(
    [{ path: "/", element: ui, action: async () => ({ kind: "save-type", state: "done" }) }],
    { initialEntries: ["/"] },
  );
  render(<RouterProvider router={router} />);
}

describe("LeaveTimeline and LeaveBreakdownCard: buckets and untyped math", () => {
  const today = "2026-11-10";

  it("buckets upcoming leave into this week, next week and later", () => {
    const rows = [
      row({ id: "r-1", startDate: "2026-11-12", endDate: "2026-11-12" }),
      row({ id: "r-2", startDate: "2026-11-20", endDate: "2026-11-20" }),
      row({ id: "r-3", startDate: "2026-12-01", endDate: "2026-12-01" }),
    ];
    const groups = groupUpcoming(rows, today);

    expect(groups.thisWeek.map((r) => r.id)).toEqual(["r-1"]);
    expect(groups.nextWeek.map((r) => r.id)).toEqual(["r-2"]);
    expect(groups.later.map((r) => r.id)).toEqual(["r-3"]);
  });

  it("renders an untyped, reasonless upcoming card without a type pill or note", () => {
    const untyped = row({
      id: "r-u",
      startDate: "2026-11-12",
      endDate: "2026-11-12",
      status: "approved",
      reason: "",
    });
    render(
      <LeaveTimeline groups={{ thisWeek: [untyped], nextWeek: [], later: [] }} today={today} />,
    );

    expect(screen.getByText("1 leave scheduled")).toBeTruthy();
    expect(screen.getByText("Starts in 2 days")).toBeTruthy();
    expect(screen.queryByText(/•/)).toBeNull();
  });

  it("explains untyped-only leave and shows the typed percentage when mixed", () => {
    const typed = row({
      id: "r-t",
      startDate: "2026-11-10",
      endDate: "2026-11-10",
      leaveTypeId: "t-earned",
      leaveTypeCode: "earned",
      leaveTypeName: "Earned Leave",
    });
    const untyped = row({
      id: "r-x",
      startDate: "2026-11-11",
      endDate: "2026-11-11",
      leaveTypeId: undefined,
      leaveTypeCode: undefined,
      leaveTypeName: undefined,
    });
    const { rerender } = render(<LeaveBreakdownCard month="2026-11" rows={[untyped]} />);
    expect(
      screen.getByText("Leave exists but carries no type — the Types tab's catalog labels it."),
    ).toBeTruthy();

    rerender(<LeaveBreakdownCard month="2026-11" rows={[typed, untyped]} />);
    expect(screen.getByText("50% typed")).toBeTruthy();
  });
});

describe("LeaveCalendarTab: empty upcoming window and holiday rail", () => {
  const emptyPage: Page<LeaveRow> = { data: [], nextCursor: null, hasMore: false };
  const summary: LeaveSummary = { activeEmployees: 4 };

  it("says when the upcoming window is empty and when no holidays are ahead", () => {
    renderRoute(
      <LeaveCalendarTab
        month="2026-11"
        page={emptyPage}
        upcoming={[]}
        upcomingHasMore={false}
        holidays={[] as HolidayRow[]}
        summary={summary}
      />,
    );

    expect(screen.getByText("No holidays ahead this year.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Timeline" }));
    expect(screen.getByText("Nothing scheduled in the upcoming window.")).toBeTruthy();
  });

  it("shows the unavailable team-size line and the upcoming truncation note", async () => {
    renderRoute(
      <LeaveCalendarTab
        month="2026-11"
        page={emptyPage}
        upcoming={[]}
        upcomingHasMore
        holidays={[] as HolidayRow[]}
        summary={null}
      />,
    );
    await waitFor(() => expect(screen.getByText(/team size is unavailable/)).toBeTruthy());
    fireEvent.click(screen.getByRole("button", { name: "Timeline" }));
    expect(
      screen.getByText(
        "More approvals exist than fit the upcoming window — use Requests for the full list.",
      ),
    ).toBeTruthy();
  });
});
