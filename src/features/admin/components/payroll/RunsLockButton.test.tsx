import { describe, expect, it } from "bun:test";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import type { PayrollMonthStatusView } from "../../payrollViews";
import type { PayrollRunView, RunSummary } from "../../payrollRunApi";
import { RunsLockButton } from "./RunsLockButton";

// The lock is the second irreversible click of the month, so its dialog
// names the figure too (product review, 2026-12-10): the owner checks the
// net pay before the month becomes final.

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

function monthStatus(overrides: Partial<PayrollMonthStatusView> = {}): PayrollMonthStatusView {
  return {
    month: "2026-11",
    runnableMonth: "2026-12",
    canRun: false,
    runBlockedReason: null,
    reminderPhase: "awaitingLock",
    pendingLeaveRequests: 0,
    missingCheckouts: 0,
    divisorConvention: "fixed-26",
    lastRunDivisor: "fixed-26",
    locked: false,
    canLock: true,
    lockBlockedReason: null,
    ownerName: "Ravi Kumar",
    ...overrides,
  };
}

const TOTALS = {
  netPay: "245300.00",
  grossEarnings: "289150.00",
  totalDeductions: "43850.00",
};

function summaryWith(
  totals: RunSummary["totals"],
  overrides: Partial<RunSummary> = {},
): RunSummary {
  return {
    month: "2026-11",
    employees: 5,
    payslips: 5,
    totals,
    skips: [],
    warnings: [],
    offCycle: { staged: 0, applied: 0, orphaned: [] },
    recovery: { outstandingBefore: "0.00", outstandingAfter: "0.00", raisedThisRun: "0.00" },
    ...overrides,
  };
}

function openLockDialog(run: PayrollRunView): HTMLElement {
  const router = createMemoryRouter(
    [
      {
        path: "/",
        element: (
          <RunsLockButton
            month="2026-11"
            status={monthStatus()}
            run={run}
            isOwner
            viewingOther={false}
          />
        ),
      },
    ],
    { initialEntries: ["/"] },
  );
  render(<RouterProvider router={router} />);
  fireEvent.click(screen.getByRole("button", { name: "Lock" }));
  return screen.getByRole("dialog");
}

describe("Lock dialog: the month's net pay", () => {
  it("shows the net pay under the permanence warning", () => {
    const dialog = openLockDialog(runRow({ summary: summaryWith(TOTALS) }));
    const figure = within(dialog).getByText("Net pay for November 2026 is ₹2,45,300.00.");
    expect(figure.previousElementSibling?.textContent).toContain("cannot be undone");
    expect(within(dialog).getByRole("button", { name: "Lock permanently" })).toBeTruthy();
  });

  it.each([
    ["an older run stored without totals", summaryWith(undefined)],
    ["a run whose totals are null", summaryWith(null)],
  ])("prints no figure at all for %s", (_label, summary) => {
    const dialog = openLockDialog(runRow({ summary }));
    expect(within(dialog).queryByText(/Net pay/)).toBeNull();
    expect(dialog.textContent).not.toContain("undefined");
    // An unknown amount is never drawn as zero.
    expect(dialog.textContent).not.toContain("₹");
  });

  it("prints no figure when the run has no summary at all", () => {
    const dialog = openLockDialog(runRow());
    expect(within(dialog).queryByText(/Net pay/)).toBeNull();
    expect(dialog.textContent).not.toContain("₹");
  });
});

function renderLockWithAction(action: () => Promise<unknown>): void {
  const router = createMemoryRouter(
    [
      {
        path: "/",
        element: (
          <RunsLockButton
            month="2026-11"
            status={monthStatus()}
            run={runRow({ status: "completed" })}
            isOwner
            viewingOther={false}
          />
        ),
        action,
      },
    ],
    { initialEntries: ["/"] },
  );
  render(<RouterProvider router={router} />);
  fireEvent.click(screen.getByRole("button", { name: "Lock" }));
}

describe("Lock dialog: confirmation, receipt and busy guard", () => {
  it("shows the receipt after the lock lands and closes from its Close button", async () => {
    renderLockWithAction(async () => ({ kind: "lock-month", state: "done" }));
    const dialog = screen.getByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Lock permanently" }));

    expect(await within(dialog).findByText("November 2026 locked")).toBeTruthy();
    expect(within(dialog).getByRole("status")).toHaveTextContent("now final");
    fireEvent.click(within(dialog).getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("shows a refused lock's message inside the dialog", async () => {
    renderLockWithAction(async () => ({
      kind: "lock-month",
      state: "error",
      message: "This month cannot be locked until the run is approved.",
    }));
    const dialog = screen.getByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Lock permanently" }));

    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "This month cannot be locked until the run is approved.",
    );
    expect(within(dialog).getByRole("button", { name: "Lock permanently" })).toBeEnabled();
  });

  it("holds the dialog open through Esc and backdrop clicks while the lock posts", async () => {
    let release!: (value: unknown) => void;
    const gate = new Promise((resolve) => {
      release = resolve;
    });
    renderLockWithAction(() => gate);
    const dialog = screen.getByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Lock permanently" }));
    await screen.findByRole("button", { name: "Locking…" });

    const cancel = new Event("cancel", { cancelable: true });
    fireEvent(dialog, cancel);
    expect(cancel.defaultPrevented).toBe(true);
    const escape = new KeyboardEvent("keydown", { key: "Escape", cancelable: true, bubbles: true });
    fireEvent(dialog, escape);
    expect(escape.defaultPrevented).toBe(true);
    fireEvent.click(dialog);
    expect(screen.getByRole("dialog")).toBeTruthy();

    release({ kind: "lock-month", state: "done" });
    expect(await screen.findByText("November 2026 locked")).toBeTruthy();
  });
});
