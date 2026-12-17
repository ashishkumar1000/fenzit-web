import { describe, expect, it } from "bun:test";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import type { PayrollMonthStatusView } from "../../payrollViews";
import type { PayrollRunView, RunSummary } from "../../payrollRunApi";
import { LooseEnds, MonthCard } from "./RunsMonthCard";

// The merged month card's title row: the month, the run's state in words
// beside it, and the times as plain facts. The failed calculation's scene
// lives in the failure card below, so the pill must not grow a drawing or an
// icon of its own — but a run that is genuinely working gets a small spinner
// and a slim progress bar beneath the header.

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

function renderMonth(run: PayrollRunView | null, status: Partial<PayrollMonthStatusView> = {}) {
  const router = createMemoryRouter(
    [
      {
        path: "/",
        element: (
          <MonthCard
            month="2026-11"
            salaryMonth="2026-11"
            viewingOther={false}
            isOwner
            status={monthStatus(status)}
            run={run}
            lock={null}
            members={[]}
            overrides={{ ok: true, data: [] }}
          />
        ),
      },
    ],
    { initialEntries: ["/"] },
  );
  return render(<RouterProvider router={router} />);
}

describe("Month card: the state and the times", () => {
  it("names a failed run beside the month, with no drawing inside the pill", () => {
    const { container } = renderMonth(runRow({ status: "failed", errorMessage: "worker exited" }));

    const pill = screen.getByText("Failed");
    expect(pill.tagName).toBe("SPAN");
    expect(pill.textContent).toBe("Failed");
    expect(pill.querySelector("svg")).toBeNull();
    // The scene belongs to the failure card, never to the header.
    expect(container.querySelector('svg[viewBox="0 0 340 300"]')).toBeNull();
  });

  it("keeps the other states in words too", () => {
    const first = renderMonth(runRow({ status: "queued" }));
    expect(screen.getByText("Waiting to start")).toBeInTheDocument();
    first.unmount();

    renderMonth(runRow({ status: "completed" }));
    expect(screen.getByText("Completed")).toBeInTheDocument();
  });

  it("shows a small spinner and a progress bar while the calculation runs", () => {
    renderMonth(runRow({ status: "running", finishedAt: null }));

    const pill = screen.getByText("In progress");
    expect(pill.querySelector("svg")).not.toBeNull();
    expect(screen.getByRole("progressbar", { name: "Calculating salary" })).toBeInTheDocument();
  });

  it("shows a dash for a finished time the wire has not answered yet", () => {
    renderMonth(runRow({ status: "running", finishedAt: null }));

    expect(screen.getByText(/Finished at/)).toHaveTextContent("Finished at —");
  });

  it("puts the month's one calculation link beside the times", () => {
    renderMonth(runRow());
    const divisor = screen.getByRole("link", { name: "Change" });
    expect(divisor.getAttribute("href")).toBe("/admin/company/payroll?tab=structures");
    expect(screen.getByText(/Started at/)).toHaveTextContent("Started at");
  });
});

/** The BE's summary for a normal month; the workbook needs slips to hold. */
function summary(overrides: Partial<RunSummary> = {}): RunSummary {
  return {
    month: "2026-11",
    employees: 5,
    payslips: 5,
    totals: { netPay: "245300.00", grossEarnings: "289150.00", totalDeductions: "43850.00" },
    skips: [],
    warnings: [],
    offCycle: { staged: 0, applied: 0, orphaned: [] },
    recovery: { outstandingBefore: "0.00", outstandingAfter: "0.00", raisedThisRun: "0.00" },
    ...overrides,
  };
}

describe("Month card: the salary workbook", () => {
  const excel = () => screen.queryByRole("button", { name: "Download Excel" });

  it("offers the download for a completed run that created payslips", () => {
    renderMonth(runRow({ summary: summary() }));
    expect(excel()).toBeInTheDocument();
  });

  it("offers no download when the run created no payslips", () => {
    renderMonth(runRow({ summary: summary({ payslips: 0 }) }));
    // The card rendered — the absence below is the rule, not a blank page.
    expect(screen.getByText("Payslips created")).toBeInTheDocument();
    expect(excel()).toBeNull();
  });

  it("offers no download for a calculation that found nobody to pay", () => {
    renderMonth(runRow({ summary: summary({ payslips: 0, status: "no_employees" }) }));
    expect(screen.getByText(/found no employees/)).toBeInTheDocument();
    expect(excel()).toBeNull();
  });
});

describe("Month card: plural loose ends, locked/read-only actions, rerun and refresh", () => {
  it("pluralises pending leaves and names a single missing check-out", () => {
    render(
      <LooseEnds
        status={monthStatus({ pendingLeaveRequests: 2, missingCheckouts: 1, canRun: true })}
      />,
    );
    expect(screen.getByText("2 pending leave requests")).toBeTruthy();
    expect(screen.getByText("1 day with a missing check-out")).toBeTruthy();
  });

  it("shows no action row for a read-only month with nothing to download", () => {
    const router = createMemoryRouter(
      [
        {
          path: "/",
          element: (
            <MonthCard
              month="2026-10"
              salaryMonth="2026-11"
              viewingOther
              isOwner
              status={monthStatus({ locked: false, canRun: false })}
              run={null}
              lock={null}
              members={[]}
              overrides={{ ok: true, data: [] }}
            />
          ),
        },
      ],
      { initialEntries: ["/"] },
    );
    render(<RouterProvider router={router} />);

    expect(screen.getByText(/This past month is read-only/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Deductions|Download Excel/ })).toBeNull();
  });

  it("asks before calculating again and lets Esc cancel the question", () => {
    renderMonth(runRow({ status: "completed", summary: summary() }));
    fireEvent.click(screen.getByRole("button", { name: "Calculate again" }));
    const dialog = screen.getByRole("dialog");
    const cancel = new Event("cancel", { cancelable: true });
    fireEvent(dialog, cancel);
    expect(cancel.defaultPrevented).toBe(true);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("shows a rerun refusal inside the confirm dialog", async () => {
    const router = createMemoryRouter(
      [
        {
          path: "/",
          element: (
            <MonthCard
              month="2026-11"
              salaryMonth="2026-11"
              viewingOther={false}
              isOwner
              status={monthStatus({ canRun: true })}
              run={runRow({ status: "completed", summary: summary() })}
              lock={null}
              members={[]}
              overrides={{ ok: true, data: [] }}
            />
          ),
          action: async () => ({
            kind: "run-trigger",
            state: "error",
            message: "This month is already being calculated.",
          }),
        },
      ],
      { initialEntries: ["/"] },
    );
    render(<RouterProvider router={router} />);
    fireEvent.click(screen.getByRole("button", { name: "Calculate again" }));
    const dialog = screen.getByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Yes, calculate again" }));

    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "This month is already being calculated.",
    );
  });

  it("revalidates from the in-flight Refresh button", async () => {
    let loads = 0;
    const router = createMemoryRouter(
      [
        {
          path: "/",
          loader: async () => {
            loads += 1;
            return null;
          },
          HydrateFallback: () => null,
          element: (
            <MonthCard
              month="2026-11"
              salaryMonth="2026-11"
              viewingOther={false}
              isOwner
              status={monthStatus({ canRun: false })}
              run={runRow({ status: "running", finishedAt: null })}
              lock={null}
              members={[]}
              overrides={{ ok: true, data: [] }}
            />
          ),
        },
      ],
      { initialEntries: ["/"] },
    );
    render(<RouterProvider router={router} />);
    fireEvent.click(await screen.findByRole("button", { name: "Refresh" }));
    await waitFor(() => expect(loads).toBeGreaterThan(1));
  });
});
