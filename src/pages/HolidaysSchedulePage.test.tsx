import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { ruleDeclarations } from "../testing/cssRules";
import type { HolidayScheduleData } from "../features/admin/holidayLoaders";
import type { HolidayRow } from "../features/admin/companyApi";
import { okSchedule, renderSchedule, stubShowModal } from "./holidaysScheduleTestSupport";

// The schedule page's one dead end: the year's reads did not arrive, so the
// table stands as a single failed card. The loader's own failure mapping is
// covered with its reads; this file renders the settled failed data to pin
// what the card must still say and what it draws beside the words.

let restoreShowModal = (): void => undefined;

beforeEach(() => {
  restoreShowModal = stubShowModal();
});

function renderFailed(): void {
  renderSchedule(() => ({ state: "failed" as const }));
}

const CHRISTMAS: HolidayRow = {
  id: "h-christmas",
  date: "2026-12-25",
  name: "Christmas",
  description: null,
  scope: "all",
  officeIds: [],
};

const loadedData: HolidayScheduleData = {
  state: "ok",
  year: "2026",
  overview: {
    year: "2026",
    holidays: [
      {
        id: "h-christmas",
        date: "2026-12-25",
        name: "Christmas",
        description: null,
        scope: "all",
        officeIds: [],
        employeesOff: 3,
      },
    ],
    offices: [{ officeId: "o-1", name: "Head Office", staffCount: 3 }],
    unassignedCount: 0,
    weeklyOffDefaults: [],
  },
  inspect: null,
  selfName: "Beta Yela",
};

afterEach(() => {
  restoreShowModal();
  cleanup();
});

describe("HolidaysSchedulePage: a failed read", () => {
  it("keeps its sentence and an enabled retry", async () => {
    renderFailed();

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("The holiday schedule could not load.");
    expect(screen.getByRole("button", { name: "Try Again" })).toBeEnabled();
  });
});

describe("HolidaysSchedulePage: the loaded schedule", () => {
  it("heads the page with the greeting h1 then the coverage card h2", async () => {
    renderSchedule(() => loadedData);

    expect(
      await screen.findByRole("heading", { level: 1, name: "Hello, Beta Yela" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 2, name: "Branch Office Coverage" }),
    ).toBeInTheDocument();
    const levels = screen.getAllByRole("heading").map((h) => Number(h.tagName.slice(1)));
    for (let i = 1; i < levels.length; i++) {
      expect(levels[i] - levels[i - 1]).toBeLessThanOrEqual(1);
    }
  });

  it("keeps the horizontal table scroll in a focusable labelled region", async () => {
    renderSchedule(() => loadedData);

    const region = await screen.findByRole("region", { name: "Holiday schedule table" });
    expect(region).toHaveAttribute("tabindex", "0");

    const table = within(region).getByRole("table", { name: "Holiday schedule table" });
    expect(within(table).getByRole("columnheader", { name: "Date" })).toBeInTheDocument();
    expect(within(table).getByRole("columnheader", { name: "Edit" })).toBeInTheDocument();
    expect(within(table).getByRole("button", { name: "Edit Christmas" })).toBeInTheDocument();
  });

  // Static declaration guard: happy-dom has no layout engine, so it cannot
  // fold the clipped header label's static position into the document width.
  it("keeps the table scroll wrapper rules that contain the hidden header label", () => {
    const css = readFileSync(join(import.meta.dir, "HolidaysSchedulePage.module.css"), "utf8");
    const wrap = ruleDeclarations(css, ".tableWrap");
    expect(wrap.position).toBe("relative");
    expect(wrap["min-width"]).toBe("0");
    expect(wrap["max-width"]).toBe("100%");
    expect(wrap["overflow-x"]).toBe("auto");
    expect(wrap["overscroll-behavior-x"]).toBe("contain");

    const focus = ruleDeclarations(css, ".tableWrap:focus-visible");
    expect(focus.outline).toBe("2px solid var(--color-border-focus)");
    expect(focus["outline-offset"]).toBe("2px");

    const hidden = ruleDeclarations(css, ".visuallyHidden");
    expect(hidden.position).toBe("absolute");
    expect(hidden.top).toBe("0");
    expect(hidden.left).toBe("0");
    expect(hidden["clip-path"]).toBe("inset(50%)");
  });
});

describe("HolidaysSchedulePage: stats, coverage and filters", () => {
  it("shows the long-weekend tile, descriptions and real coverage shares, with WFH staff", async () => {
    const rich = okSchedule({
      holidays: [
        {
          id: "h-1",
          date: "2026-11-28",
          name: "Dummy Holiday 1",
          description: "Office closed",
          scope: "offices",
          officeIds: ["o-1"],
          employeesOff: 3,
        },
        { id: "h-2", date: "2026-11-30", name: "Dummy Holiday 2", description: null, scope: "all" },
      ],
      offices: [
        { officeId: "o-1", name: "Head Office", staffCount: 3 },
        { officeId: "o-2", name: "Branch Office", staffCount: 0 },
      ],
      unassignedCount: 2,
      weeklyOffDefaults: [{ valid: "[2026-01-01,)", days: [7] }],
    });
    renderSchedule(() => rich);

    expect(
      await screen.findByRole("heading", { level: 1, name: "Hello, Beta Yela" }),
    ).toBeInTheDocument();
    const weekendTile = screen.getByText("LONG WEEKEND BREAKS").closest("section") as HTMLElement;
    expect(weekendTile).toHaveTextContent("1");
    expect(weekendTile).toHaveTextContent("3+ day breaks");
    const table = await screen.findByRole("region", { name: "Holiday schedule table" });
    expect(within(table).getByText("Office closed")).toBeInTheDocument();
    expect(within(table).getByText("Head Office")).toBeInTheDocument();
    expect(within(table).getByText("Saturday")).toBeInTheDocument();
    expect(within(table).getByText("NOVEMBER 2026")).toBeInTheDocument();

    const bars = screen.getAllByRole("img");
    expect(bars.map((bar) => bar.getAttribute("aria-label"))).toEqual([
      "3 staff",
      "0 staff",
      "2 staff",
    ]);
    expect(bars.map((bar) => (bar.firstElementChild as HTMLElement).style.width)).toEqual([
      "60%",
      "0%",
      "40%",
    ]);
    expect(screen.getByText("Work from Home staff")).toBeInTheDocument();
  });

  it("filters by office and month, falls back on an unknown office, and shows the empty state", async () => {
    const base = okSchedule({
      holidays: [
        CHRISTMAS,
        {
          id: "h-head",
          date: "2026-11-28",
          name: "Head Office Day",
          description: null,
          scope: "offices",
          officeIds: ["o-1"],
        },
        {
          id: "h-branch",
          date: "2026-08-15",
          name: "Branch Day",
          description: null,
          scope: "offices",
          officeIds: ["o-2"],
        },
        { id: "h-legacy", date: "2026-01-26", name: "Legacy Day" },
      ],
      selfName: null,
    });
    const { router } = renderSchedule(() => base, "/?office=deleted-office");
    const table = await screen.findByRole("region", { name: "Holiday schedule table" });
    expect(screen.getByRole("heading", { level: 1, name: "Hello" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "All Offices" })).toHaveAttribute("data-on", "true");
    expect(screen.getByRole("button", { name: "All Offices" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByRole("button", { name: "Head Office" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    expect(within(table).getByText("Branch Day")).toBeInTheDocument();
    expect(screen.queryByText("LONG WEEKEND BREAKS")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Head Office" }));
    await waitFor(() => expect(router.state.location.search).toBe("?office=o-1"));
    await waitFor(() => expect(screen.queryByText("Branch Day")).toBeNull());
    expect(screen.getByText("Head Office Day")).toBeInTheDocument();
    expect(screen.getByText("Legacy Day")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Branch Office" }));
    await waitFor(() => expect(router.state.location.search).toBe("?office=o-2"));
    await waitFor(() => expect(screen.queryByText("Head Office Day")).toBeNull());
    expect(screen.getByText("Branch Day")).toBeInTheDocument();
    expect(screen.getByText("Legacy Day")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "All Offices" }));
    await waitFor(() => expect(router.state.location.search).toBe(""));
    fireEvent.click(screen.getByRole("button", { name: "Aug" }));
    await waitFor(() => expect(router.state.location.search).toBe("?month=08"));
    await waitFor(() => expect(screen.queryByText("Christmas")).toBeNull());
    expect(screen.getByText("Branch Day")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Mar" }));
    await waitFor(() => expect(router.state.location.search).toBe("?month=03"));
    expect(
      screen.getByText(
        "No holidays match these filters. Clear the office or month filter, or add a holiday.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Holiday schedule table" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "All" }));
    await waitFor(() => expect(router.state.location.search).toBe(""));
    expect(
      await screen.findByRole("region", { name: "Holiday schedule table" }),
    ).toBeInTheDocument();
  });
});
