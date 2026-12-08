import { afterEach, describe, expect, it } from "bun:test";
import { screen, within } from "@testing-library/react";
import { ComponentsPanel } from "./ComponentsPanel";
import { payrollComponent, defaultComponents } from "../../../../testing/payrollPageKit";
import { renderRouted, resetFake } from "../../../../testing/extrasKit";

afterEach(resetFake);

/** The tab's own sentences, as shipped — a setup state must not reword them. */
const EMPTY_TITLE = "No salary components have been added yet.";
const EMPTY_GUIDANCE = "Please add Basic Salary first. Every employee's salary structure needs it.";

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
    const art = document.querySelector("svg");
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
    const table = screen.getByRole("table");
    expect(within(table).getByText("Basic salary")).toBeInTheDocument();
    expect(screen.queryByText(EMPTY_TITLE)).toBeNull();
    expect(screen.queryByText(EMPTY_GUIDANCE)).toBeNull();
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
});
