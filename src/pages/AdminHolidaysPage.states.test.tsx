import { afterEach, beforeEach, describe, expect, it, setSystemTime } from "bun:test";
import { cleanup, render, screen, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { AdminHolidaysPage } from "./AdminHolidaysPage";
import type { HolidaysPageData } from "../features/admin/holidayLoaders";
import type { HolidayRow } from "../features/admin/companyApi";

/**
 * The calendar page's boundary years: an empty tenant with no offices, a
 * single-office scoped year, a weekly off that produces zero long weekends,
 * and a holiday that falls today (the banner's zero-day branch).
 */

function makeData(
  overrides: {
    year?: string;
    selfName?: string | null;
    holidays?: HolidayRow[];
    offices?: Array<{ officeId: string; name: string; staffCount: number }>;
    unassignedCount?: number;
    weeklyOffDefaults?: Array<{ valid: string; days: number[] }>;
  } = {},
): HolidaysPageData {
  const year = overrides.year ?? "2026";
  return {
    state: "ok",
    year,
    selfName: overrides.selfName === undefined ? "Beta Yela" : overrides.selfName,
    overview: {
      year,
      offices: overrides.offices ?? [],
      unassignedCount: overrides.unassignedCount ?? 0,
      weeklyOffDefaults: overrides.weeklyOffDefaults ?? [],
      holidays: overrides.holidays ?? [],
    },
  };
}

function renderPage(data: HolidaysPageData, entry = "/"): void {
  const router = createMemoryRouter(
    [
      {
        path: "/",
        element: <AdminHolidaysPage />,
        loader: () => data,
        HydrateFallback: () => <p />,
      },
    ],
    { initialEntries: [entry] },
  );
  render(<RouterProvider router={router} />);
}

beforeEach(() => {
  setSystemTime(new Date("2026-06-15T06:30:00Z"));
});

afterEach(() => {
  setSystemTime();
  cleanup();
});

describe("AdminHolidaysPage: empty and single-office years", () => {
  it("renders an empty tenant with no offices, no lists, no banner and no weekend section", async () => {
    renderPage(makeData({ selfName: null }), "/");
    expect(await screen.findByRole("heading", { level: 1, name: "Hello" })).toBeInTheDocument();
    expect(screen.getByText("Official holidays across your offices")).toBeInTheDocument();
    const total = screen.getByText("TOTAL PAID HOLIDAYS").closest("section") as HTMLElement;
    expect(total).toHaveTextContent("0 official holidays · no offices set up");
    expect(total).toHaveTextContent("0 Days Off");

    expect(screen.getByText("No upcoming holidays.")).toBeInTheDocument();
    expect(screen.getByText("0 Holidays")).toBeInTheDocument();
    expect(screen.getByText("No past holidays this year.")).toBeInTheDocument();
    expect(screen.getByText("0 Passed")).toBeInTheDocument();
    expect(screen.queryByText("UPCOMING HOLIDAY")).toBeNull();
    expect(screen.queryByText("LONG WEEKEND BREAKS")).toBeNull();

    const yearNav = screen.getByRole("navigation", { name: "Calendar year" });
    expect(within(yearNav).getByRole("link", { name: /2025/ })).toHaveAttribute(
      "href",
      "/?year=2025",
    );
    expect(within(yearNav).getByRole("link", { name: /2026 Current/ })).toHaveAttribute(
      "data-active",
      "true",
    );
    expect(within(yearNav).getByRole("link", { name: /2026 Current/ })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(within(yearNav).getByRole("link", { name: /2027/ })).not.toHaveAttribute("aria-current");
    expect(within(yearNav).getByRole("link", { name: /2027/ })).toHaveAttribute(
      "href",
      "/?year=2027",
    );
  });

  it("labels a single office with a scoped holiday and keeps only listed office names", async () => {
    renderPage(
      makeData({
        offices: [{ officeId: "o-1", name: "Head Office", staffCount: 5 }],
        unassignedCount: 2,
        weeklyOffDefaults: [{ valid: "[2026-01-01,)", days: [] }],
        holidays: [
          {
            id: "h-1",
            date: "2026-08-15",
            name: "Scoped Day",
            scope: "offices",
            officeIds: ["o-1", "gone"],
          },
        ],
      }),
    );
    await screen.findByRole("heading", { level: 1, name: "Hello, Beta Yela" });

    const total = screen.getByText("TOTAL PAID HOLIDAYS").closest("section") as HTMLElement;
    expect(total).toHaveTextContent("1 official holiday");
    expect(total).toHaveTextContent("across 1 office — some holidays are office-specific");
    expect(total).toHaveTextContent("1 Day Off");
    expect(screen.getByText("1 Holiday")).toBeInTheDocument();
    const upcoming = screen
      .getByRole("heading", { name: /Upcoming in 2026/ })
      .closest("section") as HTMLElement;
    expect(upcoming).toHaveTextContent("Scoped Day");
    expect(upcoming).toHaveTextContent("Head Office");
    expect(upcoming).not.toHaveTextContent("gone");
    expect(upcoming).not.toHaveTextContent("Offices no longer listed");
    expect(screen.queryByText("LONG WEEKEND BREAKS")).toBeNull();
  });

  it("uses singular copy for one employee off and keeps the office name casing", async () => {
    renderPage(
      makeData({
        offices: [{ officeId: "o-1", name: "Head Office", staffCount: 1 }],
        holidays: [
          {
            id: "h-one",
            date: "2026-08-15",
            name: "One Person Day",
            scope: "offices",
            officeIds: ["o-1"],
            employeesOff: 1,
          },
        ],
      }),
    );
    await screen.findByRole("heading", { level: 1, name: "Hello, Beta Yela" });
    const upcoming = screen
      .getByRole("heading", { name: /Upcoming in 2026/ })
      .closest("section") as HTMLElement;
    expect(upcoming).toHaveTextContent("Saturday · 1 gets the day off");
    expect(upcoming).toHaveTextContent("Head Office");
  });

  it("shows the zero-long-weekends empty copy and a holiday-today banner with TODAY", async () => {
    renderPage(
      makeData({
        offices: [{ officeId: "o-1", name: "Head Office", staffCount: 5 }],
        weeklyOffDefaults: [{ valid: "[2026-01-01,)", days: [7] }],
        holidays: [
          {
            id: "h-today",
            date: "2026-06-15",
            name: "Today Day",
            scope: "all",
            officeIds: [],
            employeesOff: 5,
          },
          { id: "h-diwali", date: "2026-11-08", name: "Diwali", scope: "all", officeIds: [] },
        ],
      }),
    );
    await screen.findByRole("heading", { level: 1, name: "Hello, Beta Yela" });

    const total = screen.getByText("TOTAL PAID HOLIDAYS").closest("section") as HTMLElement;
    expect(total).toHaveTextContent("2 official holidays");
    expect(total).toHaveTextContent("all 1 office");
    expect(total).toHaveTextContent("2 Days Off");

    const banner = screen.getByText("UPCOMING HOLIDAY").closest("section") as HTMLElement;
    expect(banner).toHaveTextContent("Today Day");
    expect(banner).toHaveTextContent("Monday, 15 Jun 2026");
    expect(banner).toHaveTextContent("TODAY");
    expect(banner).not.toHaveTextContent("IN 0 DAYS");

    const weekend = screen.getByText("LONG WEEKEND BREAKS").closest("section") as HTMLElement;
    expect(weekend).toHaveTextContent("0 Long Weekends in 2026");
    expect(weekend).toHaveTextContent("No long weekends this year.");
    // The swallowed Sunday holiday is the regular weekend, not a break.
    expect(weekend).not.toHaveTextContent("Diwali");
  });
});
