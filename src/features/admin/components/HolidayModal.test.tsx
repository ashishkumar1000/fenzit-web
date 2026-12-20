import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import type { HolidayOverview, HolidayRow } from "../companyApi";
import type { HolidayActionResult } from "../holidayLoaders";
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

const CHRISTMAS_ROW: HolidayRow = {
  id: "h-1",
  date: "2026-12-25",
  name: "Christmas",
  description: null,
  scope: "all",
  officeIds: [],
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

function renderModalWithAction(
  action: (form: FormData) => HolidayActionResult | Promise<HolidayActionResult>,
  seed: HolidayModalSeed,
) {
  let closed = 0;
  const router = createMemoryRouter(
    [
      {
        path: "/",
        element: (
          <HolidayModal
            seed={seed}
            overview={overview}
            onClose={() => {
              closed += 1;
            }}
          />
        ),
        action: async ({ request }) => action(await request.formData()),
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

  it("puts initial focus on the name field and tracks chip state with aria-pressed", () => {
    renderModal({ date: "2026-12-16" });
    expect(document.activeElement).toBe(screen.getByLabelText(/Holiday Name/));
    const all = screen.getByRole("button", { name: "All Offices" });
    const head = screen.getByRole("button", { name: /Head Office/ });
    expect(all).toHaveAttribute("aria-pressed", "true");
    expect(head).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(head);
    expect(all).toHaveAttribute("aria-pressed", "false");
    expect(head).toHaveAttribute("aria-pressed", "true");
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

  it("close and Cancel both dismiss the dialog and notify the page exactly once", () => {
    const first = renderModal({ date: "2026-12-16" });
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(first.closedCount()).toBe(1);
    expect((screen.getByRole("dialog", { hidden: true }) as HTMLDialogElement).open).toBe(false);
    cleanup();

    const second = renderModal({ date: "2026-12-16" });
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(second.closedCount()).toBe(1);
    expect((screen.getByRole("dialog", { hidden: true }) as HTMLDialogElement).open).toBe(false);
  });
});

describe("HolidayModal: office chips, submission and busy lock", () => {
  it("toggles office chips, ships only the picked ids and lets All Offices clear them", async () => {
    const posts: Array<Record<string, string>> = [];
    const view = renderModalWithAction(
      (form) => {
        posts.push(Object.fromEntries([...form.entries()].map(([k, v]) => [String(k), String(v)])));
        return { kind: "create", state: "done" };
      },
      { date: "2026-12-16" },
    );

    const branch = screen.getByRole("button", { name: /Branch Office/ });
    const head = screen.getByRole("button", { name: /Head Office/ });
    expect(screen.getByText("Every office closes")).toBeInTheDocument();
    expect(document.querySelectorAll('input[name="officeId"]')).toHaveLength(0);

    fireEvent.click(branch);
    expect(branch).toHaveAttribute("data-on", "true");
    expect(screen.getByText("1 office selected")).toBeInTheDocument();
    expect(document.querySelectorAll('input[name="officeId"]')).toHaveLength(1);

    fireEvent.click(branch);
    expect(branch).toHaveAttribute("data-on", "false");
    expect(screen.getByText("Every office closes")).toBeInTheDocument();
    expect(document.querySelectorAll('input[name="officeId"]')).toHaveLength(0);

    fireEvent.click(branch);
    fireEvent.click(head);
    expect(screen.getByText("2 offices selected")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "All Offices" }));
    expect(screen.getByText("Every office closes")).toBeInTheDocument();
    expect(document.querySelectorAll('input[name="officeId"]')).toHaveLength(0);

    fireEvent.click(head);
    fireEvent.change(screen.getByLabelText(/Holiday Name/), {
      target: { value: "Founder's Day" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save Holiday" }));

    await waitFor(() => expect(posts).toHaveLength(1));
    expect(posts[0]).toEqual({
      intent: "create",
      officeId: "o-1",
      name: "Founder's Day",
      description: "",
      date: "2026-12-16",
    });
    await waitFor(() => expect(view.closedCount()).toBeGreaterThanOrEqual(1));
  });

  it("keeps the dialog open with the action's error alert when the save fails", async () => {
    const view = renderModalWithAction(
      () => ({
        kind: "update",
        state: "error",
        message:
          "A holiday on this date already exists. Pick another date or edit the existing one.",
      }),
      { date: "2026-12-25", holiday: CHRISTMAS_ROW },
    );

    fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(
      "A holiday on this date already exists. Pick another date or edit the existing one.",
    );
    expect(alert).toHaveAttribute("tabindex", "-1");
    await waitFor(() => expect(document.activeElement).toBe(alert));
    expect(view.closedCount()).toBe(0);
    expect((screen.getByRole("dialog") as HTMLDialogElement).open).toBe(true);
  });

  it("locks Close, Cancel, Escape and backdrop clicks while saving, then closes on done", async () => {
    let resolveAction: (result: HolidayActionResult) => void = () => undefined;
    const pending = new Promise<HolidayActionResult>((resolve) => {
      resolveAction = resolve;
    });
    const view = renderModalWithAction(() => pending, {
      date: "2026-12-25",
      holiday: CHRISTMAS_ROW,
    });

    fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));

    const saving = await screen.findByRole("button", { name: "Saving…" });
    expect(saving).toBeDisabled();
    expect(saving).toHaveAttribute("aria-busy", "true");
    expect(screen.getByRole("button", { name: "Close" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();

    const dialog = screen.getByRole("dialog") as HTMLDialogElement;
    const cancelEvent = new Event("cancel", { cancelable: true });
    fireEvent(dialog, cancelEvent);
    expect(cancelEvent.defaultPrevented).toBe(true);
    fireEvent.click(dialog);
    expect(view.closedCount()).toBe(0);
    expect(dialog.open).toBe(true);

    resolveAction({ kind: "update", state: "done" });
    await waitFor(() => expect(view.closedCount()).toBe(1));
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
