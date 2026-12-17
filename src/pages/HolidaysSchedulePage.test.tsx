import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "bun:test";
import { cleanup, render, screen, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { ruleDeclarations } from "../testing/cssRules";
import { HolidaysSchedulePage } from "./HolidaysSchedulePage";
import type { HolidayScheduleData } from "../features/admin/holidayLoaders";

// The schedule page's one dead end: the year's reads did not arrive, so the
// table stands as a single failed card. The loader's own failure mapping is
// covered with its reads; this file renders the settled failed data to pin
// what the card must still say and what it draws beside the words.

function renderWithData(loader: () => unknown): ReturnType<typeof render> {
  const router = createMemoryRouter(
    [
      {
        path: "/",
        element: <HolidaysSchedulePage />,
        loader,
        HydrateFallback: () => <p />,
      },
    ],
    { initialEntries: ["/"] },
  );
  return render(<RouterProvider router={router} />);
}

function renderFailed(): ReturnType<typeof render> {
  return renderWithData(() => ({ state: "failed" as const }));
}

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
    renderWithData(() => loadedData);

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
    renderWithData(() => loadedData);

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
