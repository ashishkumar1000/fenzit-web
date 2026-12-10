import { describe, expect, it } from "bun:test";
import { render, screen } from "@testing-library/react";
import type { RunSummary } from "../../payrollRunApi";
import { RunsMetrics } from "./RunsSummaryCard";

// The five headline numbers carry their own faint scenes in the background —
// one per tile. The scenes are decoration: hidden from assistive tech, never
// part of the value, and never in the way of a label.

function summary(): RunSummary {
  return {
    month: "2026-11",
    employees: 19,
    payslips: 18,
    skips: [],
    warnings: [],
    offCycle: { staged: 0, applied: 0, orphaned: [] },
    recovery: {
      outstandingBefore: "0.00",
      outstandingAfter: "0.00",
      raisedThisRun: "0.00",
    },
  };
}

describe("Runs metrics", () => {
  it("keeps the figures and gives each tile its own hidden scene", () => {
    const { container } = render(<RunsMetrics summary={summary()} />);

    expect(screen.getByText("Employees")).toBeInTheDocument();
    expect(screen.getByText("19")).toBeInTheDocument();
    expect(screen.getByText("Payslips created")).toBeInTheDocument();

    const tiles = container.querySelectorAll("dl > div");
    expect(tiles.length).toBe(5);
    for (const tile of tiles) {
      expect(tile.querySelector('svg[viewBox="0 0 100 100"]')).not.toBeNull();
    }
    // Exactly five scenes, each behind its tile and out of the accessibility tree.
    expect(
      container.querySelectorAll('[aria-hidden="true"] svg[viewBox="0 0 100 100"]').length,
    ).toBe(5);
  });
});
