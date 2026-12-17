import { describe, expect, it } from "bun:test";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { fmtWhen } from "../../format";
import type { PayrollMonthStatusView } from "../../payrollViews";
import type { PayrollRunView, RunSummary } from "../../payrollRunApi";
import { RunsApprovalCard } from "./RunsApprovalCard";

// The approval bar inside the month card: the receipt for everyone who can
// read the month, the button only while the backend says canApprove. The
// owner sees the receipt too (owner decision, 2026-12-10) — without a button
// and without a way to approve the same run again.

const APPROVED_AT = "2026-12-04T14:09:00.000Z";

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
    runnableMonth: "2026-11",
    canRun: true,
    runBlockedReason: null,
    reminderPhase: "awaitingLock",
    pendingLeaveRequests: 0,
    missingCheckouts: 0,
    divisorConvention: "fixed-26",
    lastRunDivisor: "fixed-26",
    locked: false,
    canLock: false,
    lockBlockedReason: null,
    ownerName: "Ravi Kumar",
    ...overrides,
  };
}

function renderCard({
  isOwner = false,
  status = {},
  run = runRow(),
  month = "2026-11",
}: {
  isOwner?: boolean;
  status?: Partial<PayrollMonthStatusView>;
  run?: PayrollRunView | null;
  month?: string;
} = {}) {
  const router = createMemoryRouter(
    [
      {
        path: "/",
        element: (
          <RunsApprovalCard
            month={month}
            status={monthStatus(status)}
            run={run}
            isOwner={isOwner}
            viewingOther={false}
          />
        ),
      },
    ],
    { initialEntries: ["/"] },
  );
  return render(<RouterProvider router={router} />);
}

const approved = {
  state: "approved" as const,
  approvedAt: APPROVED_AT,
  approvedByName: "Ravi Kumar",
  canApprove: false,
};

const pending = {
  state: "pending" as const,
  approvedAt: null,
  approvedByName: null,
  canApprove: true,
};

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

/** Opens the approve dialog on a pending run and hands back the dialog. */
function openApproveDialog(run: PayrollRunView): HTMLElement {
  renderCard({ isOwner: true, run, status: { approval: pending } });
  fireEvent.click(screen.getByRole("button", { name: "Approve salary for November 2026" }));
  return screen.getByRole("dialog");
}

describe("Approval bar: the receipt after approval", () => {
  it("names the approver and the time for the owner too", () => {
    renderCard({ isOwner: true, status: { approval: approved } });
    const receipt = screen.getByRole("status");
    expect(receipt.textContent).toBe(`Approved by Ravi Kumar on ${fmtWhen(APPROVED_AT)}.`);
  });

  it("still shows the receipt to a non-owner admin", () => {
    renderCard({ isOwner: false, status: { approval: approved } });
    expect(screen.getByRole("status").textContent).toContain("Approved by Ravi Kumar on ");
  });

  it("gives the owner no Approve button and no dialog once approved", () => {
    renderCard({ isOwner: true, status: { approval: approved } });
    expect(screen.queryByRole("button", { name: "Approve salary for November 2026" })).toBeNull();
    expect(screen.queryByRole("dialog")).toBeNull();
    // It is a receipt, so the bar itself stays on the page.
    expect(screen.getByRole("region", { name: "Owner approval" })).toBeTruthy();
  });

  it("falls back to 'the company owner' when the approver has no name", () => {
    renderCard({
      isOwner: true,
      status: { approval: { ...approved, approvedByName: null } },
    });
    expect(screen.getByRole("status").textContent).toContain("Approved by the company owner");
  });

  it("offers the button to the owner while the run is pending", () => {
    renderCard({
      isOwner: true,
      status: {
        approval: { state: "pending", approvedAt: null, approvedByName: null, canApprove: true },
      },
    });
    expect(screen.getByRole("button", { name: "Approve salary for November 2026" })).toBeTruthy();
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("names the month it approves, so the owner signs off the right one", () => {
    renderCard({
      month: "2026-12",
      isOwner: true,
      status: { approval: pending },
      run: runRow({ month: "2026-12" }),
    });
    expect(screen.getByRole("button", { name: "Approve salary for December 2026" })).toBeTruthy();
  });
});

// The owner approves a figure, not just a month (product review, 2026-12-10).
describe("Approve dialog: the month's net pay", () => {
  it("shows the net pay right under the line naming the month and employees", () => {
    const dialog = openApproveDialog(runRow({ summary: summaryWith(TOTALS) }));
    const figure = within(dialog).getByText("Net pay for November 2026 is ₹2,45,300.00.");
    expect(figure.previousElementSibling?.textContent).toContain("for 5 employees");
    expect(within(dialog).getByText(/not the permanent lock/i)).toBeTruthy();
  });

  it.each([
    ["an older run stored without totals", summaryWith(undefined)],
    ["a run whose totals are null", summaryWith(null)],
  ])("prints no figure at all for %s", (_label, summary) => {
    const dialog = openApproveDialog(runRow({ summary }));
    expect(within(dialog).queryByText(/Net pay/)).toBeNull();
    expect(dialog.textContent).not.toContain("undefined");
    // An unknown amount is never drawn as zero.
    expect(dialog.textContent).not.toContain("₹");
  });

  it("prints no figure when the run has no summary at all", () => {
    const dialog = openApproveDialog(runRow());
    expect(within(dialog).queryByText(/Net pay/)).toBeNull();
    expect(dialog.textContent).not.toContain("₹");
  });

  it("says ₹0.00 for an all-skipped run, because it really paid nothing", () => {
    const dialog = openApproveDialog(
      runRow({
        summary: summaryWith(
          { netPay: "0.00", grossEarnings: "0.00", totalDeductions: "0.00" },
          { payslips: 0 },
        ),
      }),
    );
    expect(within(dialog).getByText("Net pay for November 2026 is ₹0.00.")).toBeTruthy();
  });
});

describe("Approve dialog: the busy dismiss guard", () => {
  it("refuses a native cancel while the approval posts", async () => {
    let release!: (value: unknown) => void;
    const gate = new Promise((resolve) => {
      release = resolve;
    });
    const router = createMemoryRouter(
      [
        {
          path: "/",
          element: (
            <RunsApprovalCard
              month="2026-11"
              status={monthStatus({ approval: pending })}
              run={runRow()}
              isOwner
              viewingOther={false}
            />
          ),
          action: () => gate,
        },
      ],
      { initialEntries: ["/"] },
    );
    render(<RouterProvider router={router} />);
    fireEvent.click(screen.getByRole("button", { name: "Approve salary for November 2026" }));
    const dialog = screen.getByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Approve" }));
    await within(dialog).findByRole("button", { name: "Approving…" });

    const cancel = new Event("cancel", { cancelable: true });
    fireEvent(dialog, cancel);
    expect(cancel.defaultPrevented).toBe(true);

    release({ kind: "approve-run", state: "done" });
    await waitFor(() =>
      expect(within(dialog).getByRole("button", { name: "Approve" })).toBeEnabled(),
    );
  });
});
