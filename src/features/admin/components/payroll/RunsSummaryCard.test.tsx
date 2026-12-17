import { describe, expect, it } from "bun:test";
import { render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import type { PayrollRunView, RunSummary } from "../../payrollRunApi";
import { RunsFindings, RunsMetrics } from "./RunsSummaryCard";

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

describe("Runs findings: an orphaned extra payment's advice", () => {
  it("names the skip reason when the run left the employee out", () => {
    const summary: RunSummary = {
      month: "2026-11",
      employees: 2,
      payslips: 1,
      skips: [
        {
          employee: "Asha V",
          userId: "u-a",
          reason: "missing_join_date",
          detail: "No joining date on file",
        },
      ],
      warnings: [],
      offCycle: {
        staged: 0,
        applied: 0,
        orphaned: [{ employee: "Asha V", label: "Bonus", amount: "5000.00" }],
      },
      recovery: {
        outstandingBefore: "0.00",
        outstandingAfter: "0.00",
        raisedThisRun: "0.00",
      },
    };
    const run: PayrollRunView = {
      id: "run-1",
      month: "2026-11",
      status: "completed",
      summary,
      errorMessage: null,
      startedAt: "2026-11-25T03:10:00.000Z",
      finishedAt: "2026-11-25T03:12:00.000Z",
    };
    const router = createMemoryRouter(
      [{ path: "/", element: <RunsFindings run={run} members={[]} isOwner /> }],
      { initialEntries: ["/"] },
    );
    render(<RouterProvider router={router} />);

    expect(
      screen.getByText(/The calculation left out this employee \(No joining date\)/),
    ).toBeTruthy();
    expect(screen.getByRole("link", { name: "Open extra payments" })).toBeTruthy();
  });
});
