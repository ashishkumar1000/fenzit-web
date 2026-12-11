import { describe, expect, it } from "bun:test";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import type { PayrollMonthStatusView } from "../../payrollViews";
import type { LockView, PayrollRunView } from "../../payrollRunApi";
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

/**
 * The Runs tab's layout: the finished month keeps its one primary action and
 * the lock in the header, the approval as a strip and the ESI file below the
 * summary; a read-only past month drops the actions; a locked month shows the
 * receipt in place of the approval. (The failed-calculation cases follow.)
 */
function renderPanel(
  run: PayrollRunView | null,
  history: PayrollRunView[] = [],
  options: {
    viewingOther?: boolean;
    lock?: LockView | null;
    status?: Partial<PayrollMonthStatusView>;
  } = {},
) {
  const router = createMemoryRouter(
    [
      {
        path: "/admin/company/payroll",
        element: (
          <RunsPanel
            month="2026-11"
            salaryMonth="2026-11"
            viewingOther={options.viewingOther ?? false}
            isOwner
            monthStatus={{ ok: true, data: monthStatus(options.status) }}
            run={run}
            runStale={false}
            history={history}
            lock={{ ok: true, data: options.lock ?? null }}
            members={{ ok: true, data: [] }}
            overrides={{ ok: true, data: [] }}
          />
        ),
      },
    ],
    { initialEntries: ["/admin/company/payroll?tab=runs"] },
  );
  return render(<RouterProvider router={router} />);
}

describe("Runs tab: the month workspace", () => {
  it("keeps the calculate-again and the lock in the header for a completed month", () => {
    renderPanel(runRow({ status: "completed" }), [runRow({ status: "completed" })], {
      status: { canLock: true },
    });
    expect(screen.getByRole("button", { name: "Calculate again" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Lock" })).toBeInTheDocument();
  });

  it("shows the approval strip once the run can be approved", () => {
    renderPanel(runRow({ status: "completed" }), [runRow({ status: "completed" })], {
      status: {
        approval: { state: "pending", approvedAt: null, approvedByName: null, canApprove: true },
      },
    });
    const strip = screen.getByRole("region", { name: "Owner approval" });
    expect(
      within(strip).getByRole("button", { name: "Approve salary for November 2026" }),
    ).toBeInTheDocument();
  });

  it("keeps the run and lock actions out of a read-only past month", () => {
    renderPanel(runRow({ status: "completed" }), [runRow({ status: "completed" })], {
      viewingOther: true,
      status: { canLock: true },
    });
    expect(screen.queryByRole("button", { name: "Calculate again" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Lock" })).toBeNull();
    expect(screen.queryByRole("region", { name: "Owner approval" })).toBeNull();
    // The record still reads, and the way back to the salary month is there.
    expect(screen.getByRole("heading", { name: "November 2026" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to November 2026" })).toBeInTheDocument();
  });

  it("puts the lock's explanation and time in the month header, not a second card", () => {
    const statement =
      "You cannot make any changes to salary, deductions or attendance for this month.";
    const permanence =
      "Once the month is locked, it cannot be opened again. You cannot run the salary again or change any payslip.";
    const remedy =
      "If anything is missed, you can add it to the next month's salary. It will be paid along with the next month's salary.";
    const lock: LockView = {
      month: "2026-11",
      lockedAt: "2026-11-25T03:20:00.000Z",
      lockedBy: "u-owner",
      confirmation: { statement, permanence, remedy, stagedOffCycleLines: [] },
    };
    renderPanel(runRow({ status: "completed" }), [runRow({ status: "completed" })], {
      lock,
      status: { locked: true, canLock: false },
    });
    expect(screen.getByRole("button", { name: /Locked on/ })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Month lock" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "Month Locked" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Lock" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Calculate again" })).toBeNull();
    // The sentences ride on the info icon as a tooltip, and the same text
    // opens as a dialog from the icon or from the locked chip. The head names
    // the month: a screen reader reads the tooltip on its own.
    expect(screen.getByRole("tooltip")).toHaveTextContent("November 2026 locked");
    expect(screen.getByRole("tooltip")).toHaveTextContent(permanence);
    fireEvent.click(screen.getByRole("button", { name: "What the lock means" }));
    const info = screen.getByRole("dialog");
    expect(
      within(info).getByRole("heading", { name: "November 2026 is now final" }),
    ).toBeInTheDocument();
    expect(within(info).getByText(statement)).toBeInTheDocument();
    expect(within(info).getByText(permanence)).toBeInTheDocument();
    expect(within(info).getByText(remedy)).toBeInTheDocument();
    fireEvent.click(within(info).getByRole("button", { name: "Close" }));
    fireEvent.click(screen.getByRole("button", { name: /Locked on/ }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });
});

describe("Runs tab: a failed salary calculation", () => {
  it("shows the failure card with the alert copy and the quiet scene", () => {
    const { container } = renderPanel(runRow({ status: "failed", errorMessage: "worker exited" }));

    expect(screen.getByRole("heading", { name: "Salary calculation failed" })).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "We could not finish this salary calculation. Calculate salary again to retry.",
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

    expect(screen.getByRole("button", { name: "Calculate again" })).toBeInTheDocument();
    expect(screen.getByRole("alert").querySelector("button")).toBeNull();
  });

  it("shows no failure card for a failed run with no message on the wire", () => {
    renderPanel(runRow({ status: "failed", errorMessage: null }));

    expect(screen.queryByRole("heading", { name: "Salary calculation failed" })).toBeNull();
  });

  it("shows no failure card once the month's run completes", () => {
    renderPanel(runRow({ status: "completed" }), [runRow({ status: "completed" })]);

    expect(screen.queryByRole("heading", { name: "Salary calculation failed" })).toBeNull();
  });
});
