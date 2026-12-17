import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import type { HolidayOverview } from "../companyApi";
import { HolidayModal, type HolidayModalSeed } from "./HolidayModal";

// happy-dom has no modal dialog stack; the component only needs showModal to exist.
const originalShowModal = HTMLDialogElement.prototype.showModal;

beforeEach(() => {
  HTMLDialogElement.prototype.showModal = function showModal() {
    this.setAttribute("open", "");
  };
});

afterEach(() => {
  HTMLDialogElement.prototype.showModal = originalShowModal;
  cleanup();
});

const overview: HolidayOverview = {
  year: "2026",
  holidays: [],
  offices: [
    { officeId: "o-1", name: "Head Office", staffCount: 3 },
    { officeId: "o-2", name: "Branch Office", staffCount: 2 },
  ],
  unassignedCount: 0,
  weeklyOffDefaults: [],
};

function renderModal(seed: HolidayModalSeed, overrides: Partial<HolidayOverview> = {}) {
  let closed = 0;
  const router = createMemoryRouter(
    [
      {
        path: "/",
        element: (
          <HolidayModal
            seed={seed}
            overview={{ ...overview, ...overrides }}
            onClose={() => {
              closed += 1;
            }}
          />
        ),
      },
    ],
    { initialEntries: ["/"] },
  );
  render(<RouterProvider router={router} />);
  return { closedCount: () => closed };
}

function cssOf(): string {
  return readFileSync(join(import.meta.dir, "HolidayModal.module.css"), "utf8");
}

function block(css: string, selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?:^|\\})\\s*${escaped}\\s*\\{([^}]*)\\}`).exec(css)?.[1] ?? "";
}

describe("HolidayModal: the date and timing block", () => {
  it("shows the weekday for the chosen date and updates it when the date changes", () => {
    renderModal({ date: "2026-12-16" });

    expect(screen.getByText("Wednesday")).toBeInTheDocument();
    expect(screen.getByText("Full Day Off")).toBeInTheDocument();

    const dateInput = screen.getByLabelText(/Select Date/);
    fireEvent.change(dateInput, { target: { value: "2026-12-25" } });
    expect(screen.getByText("Friday")).toBeInTheDocument();
    expect(screen.queryByText("Wednesday")).toBeNull();
  });

  it("does not show the office picker for a single-office tenant", () => {
    renderModal(
      { date: "2026-12-16" },
      { offices: [{ officeId: "o-1", name: "Head Office", staffCount: 3 }] },
    );

    expect(screen.queryByText("Which Offices Does This Apply To?")).toBeNull();
    expect(screen.getByRole("button", { name: "Save Holiday" })).toBeInTheDocument();
  });

  it("edit mode prefills the holiday and labels the submit as Save Changes", () => {
    renderModal({
      date: "2026-12-25",
      holiday: {
        id: "h-1",
        date: "2026-12-25",
        name: "Christmas",
        description: "Winter holiday",
        scope: "offices",
        officeIds: ["o-2"],
      },
    });

    expect(screen.getByRole("heading", { name: "Edit Holiday" })).toBeInTheDocument();
    expect(screen.getByLabelText(/Holiday Name/)).toHaveValue("Christmas");
    expect(screen.getByLabelText(/Description/)).toHaveValue("Winter holiday");
    expect(screen.getByRole("button", { name: "Save Changes" })).toBeInTheDocument();
    const branchChip = screen.getByRole("button", { name: /Branch Office/ });
    expect(branchChip).toHaveAttribute("data-on", "true");
  });

  it("close and Cancel both dismiss the dialog and notify the page", () => {
    const first = renderModal({ date: "2026-12-16" });
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(first.closedCount()).toBeGreaterThanOrEqual(1);
    expect((screen.getByRole("dialog", { hidden: true }) as HTMLDialogElement).open).toBe(false);
    cleanup();

    const second = renderModal({ date: "2026-12-16" });
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(second.closedCount()).toBeGreaterThanOrEqual(1);
    expect((screen.getByRole("dialog", { hidden: true }) as HTMLDialogElement).open).toBe(false);
  });
});

describe("HolidayModal: 320px responsive and touch-target contract", () => {
  const css = cssOf();

  it("stacks the date row below 390px and keeps both columns from 390px up", () => {
    const row = block(css, ".dateRow");
    expect(row).toMatch(/grid-template-columns:\s*minmax\(0,\s*1fr\)/);
    expect(css).toMatch(
      /@media \(min-width:\s*390px\)\s*\{\s*\.dateRow\s*\{[^}]*grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/,
    );
    const dateBox = block(css, ".dateBox");
    expect(dateBox).toMatch(/min-width:\s*0/);
    expect(dateBox).toMatch(/max-width:\s*100%/);
    for (const selector of [".dateField", ".dateFact", ".input"]) {
      expect(block(css, selector)).toMatch(/min-width:\s*0/);
    }
    expect(block(css, ".input")).toMatch(/max-width:\s*100%/);
  });

  it("keeps the Full Day Off chip on one line", () => {
    expect(block(css, ".factTag")).toMatch(/white-space:\s*nowrap/);
  });

  it("gives close, Cancel and Save 44px touch targets with 14px footer text", () => {
    const close = block(css, ".close");
    expect(close).toMatch(/min-width:\s*var\(--touch-min\)/);
    expect(close).toMatch(/min-height:\s*var\(--touch-min\)/);

    for (const selector of [".quietButton", ".saveButton"]) {
      const rule = block(css, selector);
      expect(rule).toMatch(/min-height:\s*var\(--touch-min\)/);
      expect(rule).toMatch(/font-size:\s*var\(--font-size-sm\)/);
      expect(rule).toMatch(/max-width:\s*100%/);
    }
    expect(block(css, ".actions")).toMatch(/flex-wrap:\s*wrap/);
    // Tokens only: no raw hex colours in the module.
    expect(css.replace(/\/\*[\s\S]*?\*\//g, "")).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
  });
});
