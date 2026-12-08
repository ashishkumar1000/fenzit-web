import { afterEach, describe, expect, it } from "bun:test";
import { screen, within } from "@testing-library/react";
import { DeductionsPanel } from "./DeductionsPanel";
import type { DeductionHeadView } from "../../payrollViews";
import { renderRouted, resetFake } from "../../../../testing/extrasKit";

afterEach(resetFake);

const EMPTY_TITLE = "No deductions have been added yet.";
const EMPTY_GUIDANCE = "Add your first deduction and it will apply from the month you choose.";

function head(overrides: Partial<DeductionHeadView> = {}): DeductionHeadView {
  return {
    id: "h-1",
    name: "Professional Tax",
    kind: "flat",
    amount: "200.00",
    basis: null,
    effectiveFrom: "2026-04-01",
    active: true,
    updatedAt: "2026-04-01T00:00:00Z",
    ...overrides,
  };
}

describe("Deductions panel: first run", () => {
  it("draws the setup state, not an empty table, when there are no heads", () => {
    renderRouted(<DeductionsPanel heads={{ ok: true, data: [] }} />);
    expect(screen.getByText(EMPTY_TITLE)).toBeInTheDocument();
    expect(screen.getByText(EMPTY_GUIDANCE)).toBeInTheDocument();
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("keeps the add control reachable from the empty state", () => {
    renderRouted(<DeductionsPanel heads={{ ok: true, data: [] }} />);
    expect(screen.getByRole("button", { name: "Add Deduction" })).toBeInTheDocument();
  });

  it("shows the table, and no setup block, once a head exists", () => {
    renderRouted(<DeductionsPanel heads={{ ok: true, data: [head()] }} />);
    const table = screen.getByRole("table");
    expect(within(table).getByText("Professional Tax")).toBeInTheDocument();
    expect(screen.queryByText(EMPTY_TITLE)).toBeNull();
    expect(screen.queryByText(EMPTY_GUIDANCE)).toBeNull();
  });

  it("lists a stopped head too — the tab is history, not a filter", () => {
    renderRouted(<DeductionsPanel heads={{ ok: true, data: [head({ active: false })] }} />);
    expect(screen.getByText("Professional Tax")).toBeInTheDocument();
    expect(screen.queryByText(EMPTY_TITLE)).toBeNull();
  });

  it("a failed read reports the failure, not the setup state", () => {
    renderRouted(<DeductionsPanel heads={{ ok: false }} />);
    expect(screen.getByText("We could not load the deduction details.")).toBeInTheDocument();
    expect(screen.queryByText(EMPTY_TITLE)).toBeNull();
  });
});
