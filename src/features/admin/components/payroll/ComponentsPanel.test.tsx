import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { fireEvent, screen, within } from "@testing-library/react";
import { ComponentsPanel } from "./ComponentsPanel";
import { payrollComponent, defaultComponents } from "../../../../testing/payrollPageKit";
import { renderRouted, resetFake } from "../../../../testing/extrasKit";

afterEach(resetFake);

/** The tab's own sentences, as shipped — a setup state must not reword them. */
const EMPTY_TITLE = "No salary components have been added yet.";
const EMPTY_GUIDANCE = "Please add Basic salary first. Every employee's salary structure needs it.";

describe("Components panel: first run", () => {
  it("draws the setup state, not an empty table, when the library is empty", () => {
    renderRouted(<ComponentsPanel components={{ ok: true, data: [] }} />);
    expect(screen.getByText(EMPTY_TITLE)).toBeInTheDocument();
    expect(screen.getByText(EMPTY_GUIDANCE)).toBeInTheDocument();
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("offers the way out of the empty state, the same add control", () => {
    renderRouted(<ComponentsPanel components={{ ok: true, data: [] }} />);
    expect(screen.getByRole("button", { name: "Add Salary Component" })).toBeInTheDocument();
  });

  it("tells assistive tech nothing about the drawing", () => {
    renderRouted(<ComponentsPanel components={{ ok: true, data: [] }} />);
    // The card's own icon chip also carries an svg now; the assertion is
    // about the setup scene, so scope it to the empty-state block.
    const art = document.querySelector('[data-art="setup"] svg');
    expect(art).not.toBeNull();
    expect(art?.getAttribute("aria-hidden")).toBe("true");
    expect(art?.getAttribute("focusable")).toBe("false");
    expect(screen.queryByRole("img")).toBeNull();
  });

  it("shows the table and no setup block once a component exists", () => {
    renderRouted(
      <ComponentsPanel
        components={{ ok: true, data: [payrollComponent("c-1", "Basic salary", true)] }}
      />,
    );
    const table = screen.getByRole("table", { name: "Salary components table" });
    expect(within(table).getByText("Basic salary")).toBeInTheDocument();
    expect(screen.queryByText(EMPTY_TITLE)).toBeNull();
    expect(screen.queryByText(EMPTY_GUIDANCE)).toBeNull();
  });

  it("marks the Basic row and only that row", () => {
    renderRouted(<ComponentsPanel components={{ ok: true, data: defaultComponents() }} />);

    const basicRow = screen.getByText("Basic salary").closest("tr") as HTMLElement;
    expect(within(basicRow).getByText("Basic")).toBeInTheDocument();
    const plainRow = screen.getByText("House rent allowance").closest("tr") as HTMLElement;
    expect(within(plainRow).queryByText("Basic")).toBeNull();
  });

  it("keeps deactivated components in the table — the library is not a filter", () => {
    renderRouted(<ComponentsPanel components={{ ok: true, data: defaultComponents() }} />);
    expect(screen.getByText("Old allowance")).toBeInTheDocument();
  });

  it("a failed read still reports the failure and never the setup block", () => {
    renderRouted(<ComponentsPanel components={{ ok: false }} />);
    expect(screen.getByText("We could not load the salary components.")).toBeInTheDocument();
    expect(screen.queryByText(EMPTY_TITLE)).toBeNull();
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("says what Basic is, once, above the list", () => {
    renderRouted(<ComponentsPanel components={{ ok: true, data: defaultComponents() }} />);
    expect(screen.getAllByText(/Basic salary is the main part of your salary/).length).toBe(1);
    const strip = screen
      .getByText(/Basic salary is the main part of your salary/)
      .closest("p") as HTMLElement;
    // The whole paragraph, so the middle sentence (what the amount is used
    // for) is pinned too, not just the lead and the closing rule.
    expect(strip).toHaveTextContent(
      "Basic salary is the main part of your salary. PF and other amounts that depend on a " +
        "percentage of Basic salary are calculated using this amount. You can have only one " +
        "Basic salary component.",
    );
    // Above the list, not below it.
    const table = screen.getByRole("table");
    expect(strip.compareDocumentPosition(table) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("counts the library in words, with a plural when there are many", () => {
    renderRouted(<ComponentsPanel components={{ ok: true, data: defaultComponents() }} />);
    // The fixture holds Basic, House rent allowance and a turned-off Old
    // allowance: three components, two still in use.
    expect(screen.getByText("3 components · 2 active · Basic: 1")).toBeInTheDocument();
  });

  it("counts a one-component library in the singular", () => {
    renderRouted(
      <ComponentsPanel
        components={{ ok: true, data: [payrollComponent("c-1", "Basic salary", true)] }}
      />,
    );
    expect(screen.getByText("1 component · 1 active · Basic: 1")).toBeInTheDocument();
  });

  it("warns when the Basic component is turned off, because no save will pass", () => {
    // Reachable before any structure exists: the BE only refuses this
    // deactivation once a structure uses the component.
    renderRouted(
      <ComponentsPanel
        components={{ ok: true, data: [payrollComponent("c-1", "Basic salary", true, false)] }}
      />,
    );

    expect(screen.getByText("Basic salary is turned off.")).toBeInTheDocument();
    expect(screen.queryByText(/Basic salary is the main part of your salary/)).toBeNull();
    expect(screen.getByText("1 component · 0 active · Basic: none in use")).toBeInTheDocument();
  });

  it("warns when no component is Basic, because no structure can be built", () => {
    renderRouted(
      <ComponentsPanel components={{ ok: true, data: [payrollComponent("c-1", "DA", false)] }} />,
    );
    expect(screen.getByText("No component is marked Basic.")).toBeInTheDocument();
    expect(screen.queryByText(/Basic salary is the main part of your salary/)).toBeNull();
    expect(screen.getByText("1 component · 1 active · Basic: none in use")).toBeInTheDocument();
  });
});

describe("Components panel: dialog focus and touch targets", () => {
  const originalShowModal = HTMLDialogElement.prototype.showModal;
  const originalClose = HTMLDialogElement.prototype.close;

  // happy-dom has no modal dialog stack; the component only needs open/close.
  beforeEach(() => {
    HTMLDialogElement.prototype.showModal = function showModal() {
      this.setAttribute("open", "");
    };
    HTMLDialogElement.prototype.close = function close() {
      this.removeAttribute("open");
    };
  });

  afterEach(() => {
    HTMLDialogElement.prototype.showModal = originalShowModal;
    HTMLDialogElement.prototype.close = originalClose;
  });

  it("opens the Edit dialog with focus in the Component Name field, and never steals it on load", () => {
    renderRouted(<ComponentsPanel components={{ ok: true, data: defaultComponents() }} />);
    expect(document.activeElement).toBe(document.body);

    fireEvent.click(screen.getAllByRole("button", { name: "Edit" })[0]);
    const dialog = document.querySelector("dialog[open]") as HTMLElement;
    expect(dialog).not.toBeNull();
    const nameField = within(dialog).getByLabelText("Component Name");
    expect(document.activeElement).toBe(nameField);
  });

  it("opens the Add dialog with focus in the Component Name field", () => {
    renderRouted(<ComponentsPanel components={{ ok: true, data: [] }} />);
    expect(document.activeElement).toBe(document.body);

    fireEvent.click(screen.getByRole("button", { name: "Add Salary Component" }));
    const dialog = document.querySelector("dialog[open]") as HTMLElement;
    expect(dialog).not.toBeNull();
    expect(document.activeElement).toBe(within(dialog).getByLabelText("Component Name"));
  });

  it("gives the shared dialog buttons 44px height and 14px text, and 44px checkbox rows", () => {
    const css = readFileSync(join(import.meta.dir, "..", "JobSettingsDialog.module.css"), "utf8");
    const rule = (selector: string) => {
      const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      return new RegExp(`(?:^|\\})\\s*${escaped}\\s*\\{([^}]*)\\}`).exec(css)?.[1] ?? "";
    };
    for (const selector of [".quietButton", ".saveButton"]) {
      const body = rule(selector);
      expect(body).toMatch(/min-height:\s*var\(--touch-min\)/);
      expect(body).toMatch(/font-size:\s*var\(--font-size-sm\)/);
    }
    expect(rule(".switchRow")).toMatch(/min-height:\s*var\(--touch-min\)/);
  });
});
