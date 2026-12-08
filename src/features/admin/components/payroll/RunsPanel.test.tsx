import { describe, expect, it } from "bun:test";
import { render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import type { PayrollMonthStatusView } from "../../payrollViews";
import type { PayrollRunView } from "../../payrollRunApi";
import { RunsPanel } from "./RunsPanel";

// The Runs tab's failed calculation: the month's own retry sits in the month
// card above, and the failure card carries the words plus one quiet scene.
// The scene never says the pay is wrong, and the copy is the alert.

function monthStatus(overrides: Partial<PayrollMonthStatusView> = {}): PayrollMonthStatusView {
  return {
    month: "2026-11",
    runnableMonth: "2026-11",
    canRun: true,
    runBlockedReason: null,
    reminderPhase: "awaitingLock",
    pendingLeaveRequests: 0,
    missingCheckouts: 0,
    divisorConvention: "fixed-26",
    lastRunDivisor: null,
    locked: false,
    canLock: false,
    lockBlockedReason: null,
    ownerName: "Ravi Kumar",
    ...overrides,
  };
}

function runRow(overrides: Partial<PayrollRunView> = {}): PayrollRunView {
  return {
    id: "run-1",
    month: "2026-11",
    status: "completed",
    summary: null,
    errorMessage: null,
    startedAt: "2026-11-25T03:10:00.000Z",
    finishedAt: "2026-11-25T03:12:00.000Z",
    ...overrides,
  };
}

function renderPanel(run: PayrollRunView | null, history: PayrollRunView[] = []) {
  const router = createMemoryRouter(
    [
      {
        path: "/admin/company/payroll",
        element: (
          <RunsPanel
            month="2026-11"
            salaryMonth="2026-11"
            viewingOther={false}
            isOwner
            monthStatus={{ ok: true, data: monthStatus() }}
            run={run}
            runStale={false}
            history={history}
            lock={{ ok: true, data: null }}
            members={{ ok: true, data: [] }}
          />
        ),
      },
    ],
    { initialEntries: ["/admin/company/payroll?tab=runs"] },
  );
  return render(<RouterProvider router={router} />);
}

describe("Runs tab: a failed salary calculation", () => {
  it("shows the failure card with the alert copy and the quiet scene", () => {
    const { container } = renderPanel(runRow({ status: "failed", errorMessage: "worker exited" }));

    expect(screen.getByRole("heading", { name: "Salary Calculation Failed" })).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "We could not finish this salary calculation. Start it again to retry.",
    );

    // The drawing is decoration: it is skipped by assistive tech and never
    // stands in for the sentence above it.
    const art = container.querySelector('svg[viewBox="0 0 340 300"]');
    expect(art).not.toBeNull();
    expect(art?.getAttribute("aria-hidden")).toBe("true");
    expect(art?.getAttribute("focusable")).toBe("false");
    expect(screen.queryByRole("img")).toBeNull();
  });

  it("keeps the retry in the month card, out of the failure card", () => {
    renderPanel(runRow({ status: "failed", errorMessage: "worker exited" }));

    expect(screen.getByRole("button", { name: "Calculate Again" })).toBeInTheDocument();
    expect(screen.getByRole("alert").querySelector("button")).toBeNull();
  });

  it("shows no failure card for a failed run with no message on the wire", () => {
    renderPanel(runRow({ status: "failed", errorMessage: null }));

    expect(screen.queryByRole("heading", { name: "Salary Calculation Failed" })).toBeNull();
  });

  it("shows no failure card once the month's run completes", () => {
    renderPanel(runRow({ status: "completed" }), [runRow({ status: "completed" })]);

    expect(screen.queryByRole("heading", { name: "Salary Calculation Failed" })).toBeNull();
  });
});
