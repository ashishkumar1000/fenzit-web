import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import type { PayrollMonthStatusView } from "../../payrollViews";
import type { PayrollRunView, RunSummary } from "../../payrollRunApi";
import { writeSession } from "../../../../services/session";
import {
  clearApiBase,
  installFetchMock,
  jsonResponse,
  restoreFetchMock,
  setRespond,
  useApiBase,
} from "../../../../testing/fetchMock";
import {
  resetPayrollRunWatcherForTests,
  setPayrollRunWatcherDelaysForTests,
} from "../../payrollRunWatcher";
import { RunsPanel } from "./RunsPanel";

// The Runs panel's two remaining seams: its failed-read card, and the module
// watcher revalidating the mounted route when a polled run lands terminal.

const MONTH: PayrollMonthStatusView = {
  month: "2026-11",
  runnableMonth: "2026-11",
  canRun: false,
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
};

const summary: RunSummary = {
  month: "2026-11",
  employees: 2,
  payslips: 2,
  skips: [],
  warnings: [],
  offCycle: { staged: 0, applied: 0, orphaned: [] },
  recovery: { outstandingBefore: "0.00", outstandingAfter: "0.00", raisedThisRun: "0.00" },
};

function run(status: PayrollRunView["status"]): PayrollRunView {
  return {
    id: "run-1",
    month: "2026-11",
    status,
    summary: status === "completed" ? summary : null,
    errorMessage: null,
    startedAt: "2026-11-25T03:10:00Z",
    finishedAt: status === "completed" ? "2026-11-25T03:12:00Z" : null,
  };
}

beforeAll(() => useApiBase());
afterAll(() => clearApiBase());

beforeEach(() => {
  installFetchMock();
  writeSession({ token: "tok-1", name: "Ravi" });
  resetPayrollRunWatcherForTests();
});

afterEach(() => {
  restoreFetchMock();
  resetPayrollRunWatcherForTests();
  window.localStorage.clear();
});

describe("RunsPanel: failed reads and watcher revalidation", () => {
  it("renders the failed card when a required read is not ok", () => {
    setRespond(() => jsonResponse({}));
    const router = createMemoryRouter(
      [
        {
          path: "/",
          element: (
            <RunsPanel
              month="2026-11"
              salaryMonth="2026-11"
              viewingOther={false}
              isOwner
              monthStatus={{ ok: true, data: MONTH }}
              run={null}
              runStale={false}
              history={[]}
              lock={{ ok: false }}
              members={{ ok: true, data: [] }}
              overrides={{ ok: true, data: [] }}
            />
          ),
        },
      ],
      { initialEntries: ["/"] },
    );
    render(<RouterProvider router={router} />);

    expect(screen.getByText("We could not load the salary details.")).toBeTruthy();
  });

  it("revalidates its route when a watched run completes", async () => {
    let loads = 0;
    setRespond(() => jsonResponse([run("completed")]));
    setPayrollRunWatcherDelaysForTests(5, 5_000);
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
            <RunsPanel
              month="2026-11"
              salaryMonth="2026-11"
              viewingOther={false}
              isOwner
              monthStatus={{ ok: true, data: MONTH }}
              run={run("queued")}
              runStale={false}
              history={[]}
              lock={{ ok: true, data: null }}
              members={{ ok: true, data: [] }}
              overrides={{ ok: true, data: [] }}
            />
          ),
        },
      ],
      { initialEntries: ["/"] },
    );
    render(<RouterProvider router={router} />);
    await waitFor(() => expect(loads).toBe(1));

    await waitFor(() => expect(loads).toBeGreaterThan(1), { timeout: 1000 });
  });
});
