import { afterEach, beforeEach, describe, expect, it, setSystemTime } from "bun:test";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { AdminHolidaysPage } from "./AdminHolidaysPage";
import type { HolidaysPageData } from "../features/admin/holidayLoaders";

/**
 * The calendar page's navigation and focus contract: month arrows carry the
 * shifted year (Dec ↔ Jan), Today returns to the IST month, year links
 * refetch, a focused cell's full ring is scrolled into view, a focused
 * Add Holiday uses the viewed year's January 1, and a slow navigation swaps
 * the grid for its own skeleton.
 */

function okData(year: string): Extract<HolidaysPageData, { state: "ok" }> {
  return {
    state: "ok",
    year,
    selfName: "Beta Yela",
    overview: {
      year,
      offices: [{ officeId: "o-1", name: "Head Office", staffCount: 4 }],
      unassignedCount: 0,
      weeklyOffDefaults: [],
      holidays: [
        {
          id: `h-${year}`,
          date: `${year}-12-25`,
          name: "Christmas",
          scope: "all",
          officeIds: [],
        },
      ],
    },
  };
}

function loaderFromRequest({ request }: { request: Request }): HolidaysPageData {
  const asked = new URL(request.url).searchParams.get("year");
  return okData(asked !== null && /^\d{4}$/.test(asked) ? asked : "2026");
}

function renderPage(
  loader: (args: { request: Request }) => unknown,
  entry = "/",
): { router: ReturnType<typeof createMemoryRouter> } & ReturnType<typeof render> {
  const router = createMemoryRouter(
    [
      {
        path: "/",
        element: <AdminHolidaysPage />,
        loader,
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

describe("AdminHolidaysPage: month, year and Today navigation", () => {
  it("month arrows roll across the year edge and Today returns to the IST month", async () => {
    const { router } = renderPage(loaderFromRequest, "/?year=2026&month=2026-01");
    await screen.findByRole("heading", { name: "January 2026" });
    expect(screen.getByRole("button", { name: "Today" })).toBeEnabled();

    fireEvent.click(screen.getByRole("button", { name: "Previous month" }));
    await waitFor(() => expect(router.state.location.search).toBe("?year=2025&month=2025-12"));
    expect(await screen.findByRole("heading", { name: "December 2025" })).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "25 December 2025, holiday: Christmas" }),
    ).toBeInTheDocument();
    expect(
      within(screen.getByRole("navigation", { name: "Calendar year" })).getByRole("link", {
        name: /2025/,
      }),
    ).toHaveAttribute("data-active", "true");

    fireEvent.click(screen.getByRole("button", { name: "Next month" }));
    await waitFor(() => expect(router.state.location.search).toBe("?year=2026&month=2026-01"));
    expect(await screen.findByRole("heading", { name: "January 2026" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Today" }));
    await waitFor(() => expect(router.state.location.search).toBe("?year=2026&month=2026-06"));
    expect(await screen.findByRole("heading", { name: "June 2026" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Today" })).toBeDisabled();
  });

  it("falls back from a malformed month param and refetches when a year link is clicked", async () => {
    const { router } = renderPage(loaderFromRequest, "/?year=2026&month=bad");
    await screen.findByRole("heading", { name: "June 2026" });

    fireEvent.click(
      within(screen.getByRole("navigation", { name: "Calendar year" })).getByRole("link", {
        name: /2027/,
      }),
    );
    await waitFor(() => expect(router.state.location.search).toBe("?year=2027"));
    expect(await screen.findByRole("heading", { name: "June 2027" })).toBeInTheDocument();
  });

  it("Add Holiday on another viewed year seeds January 1 of that year", async () => {
    renderPage(() => okData("2025"), "/?year=2025");
    await screen.findByRole("heading", { level: 1, name: "Hello, Beta Yela" });

    fireEvent.click(screen.getByRole("button", { name: "+ Add Holiday" }));
    expect(await screen.findByRole("heading", { name: "Add New Holiday" })).toBeInTheDocument();
    expect(screen.getByLabelText(/Select Date/)).toHaveValue("2025-01-01");
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("heading", { name: "Add New Holiday" })).toBeNull();
  });
});

describe("AdminHolidaysPage: focused calendar cell reveal", () => {
  it("scrolls the grid sideways and the page vertically to bring the focused ring inside", async () => {
    renderPage(() => okData("2026"), "/");
    await screen.findByRole("heading", { name: "June 2026" });
    const grid = screen.getByRole("region", { name: "Holiday calendar, June 2026" });
    const cell = within(grid).getByRole("button", { name: "15 June 2026, today" });

    const rect = (left: number, top: number, right: number, bottom: number): DOMRect =>
      ({
        left,
        top,
        right,
        bottom,
        width: right - left,
        height: bottom - top,
        x: left,
        y: top,
        toJSON: () => ({}),
      }) as DOMRect;
    const setGridRect = (value: DOMRect) => {
      Object.defineProperty(grid, "getBoundingClientRect", {
        configurable: true,
        value: () => value,
      });
    };
    const setCellRect = (value: DOMRect) => {
      Object.defineProperty(cell, "getBoundingClientRect", {
        configurable: true,
        value: () => value,
      });
    };
    const realScrollBy = window.scrollBy;
    const scrolls: ScrollToOptions[] = [];
    window.scrollBy = ((options: ScrollToOptions) => {
      scrolls.push(options);
    }) as typeof window.scrollBy;
    const innerHeightDescriptor = Object.getOwnPropertyDescriptor(window, "innerHeight");
    Object.defineProperty(window, "innerHeight", { configurable: true, value: 200 });
    try {
      setGridRect(rect(0, 0, 100, 100));
      grid.scrollLeft = 0;
      setCellRect(rect(95, 10, 105, 30));
      fireEvent.focus(cell);
      expect(grid.scrollLeft).toBe(9);
      expect(scrolls).toEqual([]);

      grid.scrollLeft = 50;
      setGridRect(rect(50, 0, 500, 100));
      setCellRect(rect(40, 10, 60, 30));
      fireEvent.focus(cell);
      expect(grid.scrollLeft).toBe(36);
      expect(scrolls).toEqual([]);

      setGridRect(rect(0, 0, 100, 100));
      setCellRect(rect(10, -10, 30, 10));
      fireEvent.focus(cell);
      expect(scrolls).toEqual([{ top: -14, left: 0, behavior: "instant" }]);

      setCellRect(rect(10, 10, 30, 250));
      fireEvent.focus(cell);
      expect(scrolls[1]).toEqual({ top: 54, left: 0, behavior: "instant" });
    } finally {
      window.scrollBy = realScrollBy;
      if (innerHeightDescriptor !== undefined) {
        Object.defineProperty(window, "innerHeight", innerHeightDescriptor);
      }
    }
  });
});

describe("AdminHolidaysPage: a slow month navigation", () => {
  it("swaps the grid for its skeleton while loading, then returns the new month", async () => {
    const base = okData("2026");
    let calls = 0;
    let release: (data: HolidaysPageData) => void = () => undefined;
    const loader = () => {
      calls += 1;
      if (calls === 1) return base;
      return new Promise<HolidaysPageData>((resolve) => {
        release = resolve;
      });
    };
    const { router } = renderPage(loader, "/");
    await screen.findByRole("heading", { name: "June 2026" });

    fireEvent.click(screen.getByRole("button", { name: "Next month" }));
    await waitFor(() => expect(calls).toBe(2));
    await waitFor(
      () => expect(screen.queryByRole("region", { name: /Holiday calendar/ })).toBeNull(),
      { timeout: 1_500 },
    );
    expect(screen.queryByText("TOTAL PAID HOLIDAYS")).toBeNull();
    await act(async () => {
      release(base);
    });
    expect(
      await screen.findByRole("heading", { name: "July 2026" }, { timeout: 2_500 }),
    ).toBeInTheDocument();
    expect(router.state.location.search).toBe("?year=2026&month=2026-07");
  });
});
