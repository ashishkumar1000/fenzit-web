import { afterEach, beforeEach, describe, expect, it, setSystemTime } from "bun:test";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { AdminHolidaysPage } from "./AdminHolidaysPage";
import type { HolidaysPageData } from "../features/admin/holidayLoaders";

// The calendar page's one dead end: the year's reads did not arrive, so the
// section stands as a single failed card. The loader's own failure mapping is
// covered with its reads; this file renders the settled failed data to pin
// what the card must still say and what it draws beside the words.

function renderFailed(): ReturnType<typeof render> {
  const router = createMemoryRouter(
    [
      {
        path: "/",
        element: <AdminHolidaysPage />,
        loader: () => ({ state: "failed" as const }),
        HydrateFallback: () => <p />,
      },
    ],
    { initialEntries: ["/"] },
  );
  return render(<RouterProvider router={router} />);
}

const RICH: HolidaysPageData = {
  state: "ok",
  year: "2026",
  selfName: "Beta Yela",
  overview: {
    year: "2026",
    offices: [
      { officeId: "o-1", name: "Head Office", staffCount: 4 },
      { officeId: "o-2", name: "Branch Office", staffCount: 2 },
    ],
    unassignedCount: 1,
    weeklyOffDefaults: [{ valid: "[2026-01-01,)", days: [7] }],
    holidays: [
      { id: "h-republic", date: "2026-01-26", name: "Republic Day", scope: "all", officeIds: [] },
      { id: "h-holi", date: "2026-03-03", name: "Holi", scope: "all", officeIds: [] },
      {
        id: "h-founders",
        date: "2026-06-18",
        name: "Founders Day",
        description: "Company birthday",
        scope: "offices",
        officeIds: ["o-2"],
        employeesOff: 2,
      },
      {
        id: "h-independence",
        date: "2026-08-15",
        name: "Independence Day",
        scope: "all",
        officeIds: [],
        employeesOff: 7,
      },
      {
        id: "h-removed",
        date: "2026-09-05",
        name: "Removed Office Day",
        scope: "offices",
        officeIds: ["gone"],
      },
      { id: "h-gandhi", date: "2026-10-02", name: "Gandhi Jayanti", scope: "all", officeIds: [] },
      { id: "h-diwali", date: "2026-11-08", name: "Diwali", scope: "all", officeIds: [] },
      { id: "h-dummy1", date: "2026-11-28", name: "Dummy Holiday 1", scope: "all", officeIds: [] },
      { id: "h-dummy2", date: "2026-11-30", name: "Dummy Holiday 2", scope: "all", officeIds: [] },
      { id: "h-christmas", date: "2026-12-25", name: "Christmas", scope: "all", officeIds: [] },
    ],
  },
};

function renderLoaded(
  data: HolidaysPageData = RICH,
  entry = "/",
): { router: ReturnType<typeof createMemoryRouter> } & ReturnType<typeof render> {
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
  const view = render(<RouterProvider router={router} />);
  return { ...view, router };
}

const originalShowModal = HTMLDialogElement.prototype.showModal;

beforeEach(() => {
  setSystemTime(new Date("2026-06-15T06:30:00Z"));
  HTMLDialogElement.prototype.showModal = function showModal() {
    this.setAttribute("open", "");
  };
});

afterEach(() => {
  HTMLDialogElement.prototype.showModal = originalShowModal;
  setSystemTime();
  cleanup();
});

describe("AdminHolidaysPage: a failed read", () => {
  it("keeps its sentence, an enabled retry, and the section's way out", async () => {
    renderFailed();

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("The holiday calendar could not load.");
    expect(screen.getByRole("button", { name: "Try Again" })).toBeEnabled();
    // The header and the tab strip stay: the reader knows which page failed
    // and the strip is the way out of the panel.
    expect(screen.getByRole("heading", { name: "Holidays & Time-off" })).toBeInTheDocument();
    const strip = screen.getByRole("navigation", { name: "Page sections" });
    expect(within(strip).getByRole("link", { name: "Calendar" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(within(strip).getByRole("link", { name: "Full List" })).toHaveAttribute(
      "href",
      "/admin/company/holidays/schedule",
    );
    expect(within(strip).getByRole("link", { name: "Bulk Upload" })).toHaveAttribute(
      "href",
      "/admin/company/holidays/upload",
    );
  });
});

describe("AdminHolidaysPage: the loaded year", () => {
  it("renders the header, totals, long weekend card, banner, upcoming and past lists", async () => {
    renderLoaded();
    expect(
      await screen.findByRole("heading", { level: 1, name: "Hello, Beta Yela" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Official holidays for all 2 offices · Head Office & Branch Office"),
    ).toBeInTheDocument();
    const crumbs = screen.getByRole("navigation", { name: "Breadcrumb" });
    expect(within(crumbs).getByRole("link", { name: "Workspace" })).toHaveAttribute(
      "href",
      "/admin",
    );
    expect(within(crumbs).getByText("Holidays & Time-off")).toHaveAttribute("aria-current", "page");

    const total = screen.getByText("TOTAL PAID HOLIDAYS").closest("section") as HTMLElement;
    expect(total).toHaveTextContent("10 official holidays");
    expect(total).toHaveTextContent("across 2 offices — some holidays are office-specific");
    expect(total).toHaveTextContent("10 Days Off");

    const banner = screen.getByText("UPCOMING HOLIDAY").closest("section") as HTMLElement;
    expect(banner).toHaveTextContent("Founders Day");
    expect(banner).toHaveTextContent("Thursday, 18 Jun 2026");
    expect(banner).toHaveTextContent(/IN\s*3\s*DAYS/);

    const upcoming = screen
      .getByRole("heading", { name: /Upcoming in 2026/ })
      .closest("section") as HTMLElement;
    expect(upcoming).toHaveTextContent("8 Holidays");
    expect(within(upcoming).getByRole("link", { name: "See Full List →" })).toHaveAttribute(
      "href",
      "/admin/company/holidays/schedule?year=2026",
    );
    const upcomingRows = within(upcoming).getAllByRole("listitem");
    expect(upcomingRows.map((row) => row.querySelector("strong")?.textContent)).toEqual([
      "Founders Day",
      "Independence Day",
      "Removed Office Day",
      "Gandhi Jayanti",
    ]);
    expect(upcomingRows[0]).toHaveTextContent("Thursday · 2 get the day off");
    expect(upcomingRows[0]).toHaveTextContent("Branch Office");
    expect(upcomingRows[1]).toHaveTextContent("Saturday · 7 get the day off");
    expect(upcomingRows[1]).toHaveTextContent("All Offices");
    expect(upcomingRows[2]).toHaveTextContent("0 get the day off");
    expect(upcomingRows[2]).toHaveTextContent("Offices no longer listed");

    fireEvent.click(within(upcomingRows[0]).getByRole("button", { name: "Edit" }));
    expect(await screen.findByRole("heading", { name: "Edit Holiday" })).toBeInTheDocument();
    expect(screen.getByLabelText(/Holiday Name/)).toHaveValue("Founders Day");
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    const past = screen
      .getByRole("heading", { name: "Past Holidays This Year" })
      .closest("section") as HTMLElement;
    expect(past).toHaveTextContent("2 Passed");
    const pastRows = within(past).getAllByRole("listitem");
    expect(pastRows.map((row) => row.textContent)).toEqual([
      "✓03 Mar 2026 · Holi",
      "✓26 Jan 2026 · Republic Day",
    ]);

    const weekend = screen.getByText("LONG WEEKEND BREAKS").closest("section") as HTMLElement;
    expect(weekend).toHaveTextContent("1 Long Weekend in 2026");
    expect(weekend).toHaveTextContent("Dummy Holiday 1 + Dummy Holiday 2");
    expect(weekend).toHaveTextContent("3 Days Off");
    expect(weekend).toHaveTextContent("Sat, Nov 28 – Nov 30");
    expect(weekend).toHaveTextContent("great time for team vacation planning");
  });

  it("calendar cells open create or edit modals; How opens and closes the long-weekend explainer", async () => {
    renderLoaded();
    await screen.findByRole("heading", { level: 1, name: "Hello, Beta Yela" });

    const region = screen.getByRole("region", { name: "Holiday calendar, June 2026" });
    expect(region).toHaveAttribute("tabindex", "0");
    expect(within(region).getByText("SUN")).toBeInTheDocument();
    expect(within(region).getByText("SAT")).toBeInTheDocument();
    const todayCell = within(region).getByRole("button", { name: "15 June 2026, today" });
    expect(todayCell).toHaveAttribute("data-today", "true");
    expect(todayCell).toHaveAttribute("data-off", "false");
    expect(todayCell).toHaveAttribute("aria-current", "date");
    expect(within(region).getByRole("button", { name: "7 June 2026, weekly off" })).toHaveAttribute(
      "data-off",
      "true",
    );

    const holidayCell = within(region).getByRole("button", {
      name: "18 June 2026, holiday: Founders Day",
    });
    expect(holidayCell).toHaveAttribute("data-holiday", "true");
    expect(within(holidayCell).getByTitle("Founders Day")).toBeInTheDocument();
    fireEvent.click(holidayCell);
    expect(await screen.findByRole("heading", { name: "Edit Holiday" })).toBeInTheDocument();
    expect(screen.getByLabelText(/Select Date/)).toHaveValue("2026-06-18");
    expect(screen.getByLabelText(/Holiday Name/)).toHaveValue("Founders Day");
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    fireEvent.click(within(region).getByRole("button", { name: "17 June 2026" }));
    expect(await screen.findByRole("heading", { name: "Add New Holiday" })).toBeInTheDocument();
    expect(screen.getByLabelText(/Select Date/)).toHaveValue("2026-06-17");
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    fireEvent.click(screen.getByRole("button", { name: "+ Add Holiday" }));
    expect(await screen.findByRole("heading", { name: "Add New Holiday" })).toBeInTheDocument();
    expect(screen.getByLabelText(/Select Date/)).toHaveValue("2026-06-15");
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.getByRole("button", { name: "Today" })).toBeDisabled();

    fireEvent.click(screen.getByRole("button", { name: "How long weekends are calculated" }));
    expect(
      await screen.findByRole("heading", { name: "How Long Weekends Are Calculated" }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Got it" }));
    expect(screen.queryByRole("heading", { name: "How Long Weekends Are Calculated" })).toBeNull();
  });
});
