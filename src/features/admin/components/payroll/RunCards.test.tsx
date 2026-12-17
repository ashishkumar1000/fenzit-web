import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import type { MemberRow } from "../../companyApi";
import type { PayrollRunView, RunSummary } from "../../payrollRunApi";
import { member, renderRouted, resetFake } from "../../../../testing/extrasKit";
import { writeSession } from "../../../../services/session";
import { RunsPanel } from "./RunsPanel";
import {
  clearApiBase,
  installFetchMock,
  restoreFetchMock,
  useApiBase,
} from "../../../../testing/fetchMock";
import { RunsEsiExportCard } from "./RunsEsiExportCard";
import { RunsMessagesCard } from "./RunsMessagesCard";
import { RunsSkippedCard } from "./RunsSkippedCard";

// The run's notice cards: the ESI export's blocked/session/save failures, the
// messages dialog's close paths and neutral note category, and the skipped
// card's dialog close paths plus the joining-date editor's missing-record and
// refused-save states.

function runWith(summary: Partial<RunSummary>): PayrollRunView {
  return {
    id: "run-1",
    month: "2026-11",
    status: "completed",
    summary: {
      month: "2026-11",
      employees: 2,
      payslips: 2,
      skips: [],
      warnings: [],
      offCycle: { staged: 0, applied: 0, orphaned: [] },
      recovery: { outstandingBefore: "0.00", outstandingAfter: "0.00", raisedThisRun: "0.00" },
      ...summary,
    },
    errorMessage: null,
    startedAt: "2026-11-25T03:10:00Z",
    finishedAt: "2026-11-25T03:12:00Z",
  };
}

const asha = member("u-a", "Asha V");

function renderRoutedElement(routes: Parameters<typeof createMemoryRouter>[0]) {
  const router = createMemoryRouter(routes, { initialEntries: ["/"] });
  render(<RouterProvider router={router} />);
}

beforeAll(() => useApiBase());
afterAll(() => clearApiBase());
beforeEach(() => installFetchMock());
afterEach(() => {
  restoreFetchMock();
  resetFake();
});

describe("RunsEsiExportCard: blocked and failed downloads", () => {
  it("says a past month has nothing to export and disables the button", () => {
    render(<RunsEsiExportCard month="2026-10" run={null} runStale={false} viewingOther />);
    expect(screen.getByText("This month has no salary calculation to export.")).toBeTruthy();
    expect(screen.getByRole("button", { name: /Download ESI file/ })).toBeDisabled();
  });

  it("does not call the wire once the session is gone", () => {
    render(
      <RunsEsiExportCard month="2026-11" run={runWith({})} runStale={false} viewingOther={false} />,
    );
    fireEvent.click(screen.getByRole("button", { name: /Download ESI file/ }));
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Your session has expired. Please sign in again.",
    );
  });

  it("reports the browser refusing the saved file", async () => {
    writeSession({ token: "tok-1", name: "Ravi" });
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async () =>
      new Response(new Blob(["xls"], { type: "application/vnd.ms-excel" }), {
        status: 200,
        headers: { "content-type": "application/vnd.ms-excel" },
      })) as unknown as typeof fetch;
    const originalCreate = URL.createObjectURL;
    URL.createObjectURL = (() => {
      throw new Error("blocked");
    }) as typeof URL.createObjectURL;
    try {
      render(
        <RunsEsiExportCard
          month="2026-11"
          run={runWith({})}
          runStale={false}
          viewingOther={false}
        />,
      );
      fireEvent.click(screen.getByRole("button", { name: /Download ESI file/ }));
      expect(await screen.findByRole("alert")).toHaveTextContent(
        "Your browser did not save the file. Try the download again.",
      );
    } finally {
      URL.createObjectURL = originalCreate;
      globalThis.fetch = originalFetch;
      window.localStorage.clear();
    }
  });
});

describe("RunsMessagesCard: dialog close paths and neutral note", () => {
  it("labels an unexplained note as Note and closes on Close, Esc and backdrop", () => {
    render(<RunsMessagesCard warnings={["Please review the records."]} members={[asha]} />);
    fireEvent.click(screen.getByRole("button", { name: "Review" }));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText("Note")).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Review" }));
    const again = screen.getByRole("dialog");
    const cancel = new Event("cancel", { cancelable: true });
    fireEvent(again, cancel);
    expect(cancel.defaultPrevented).toBe(true);
    expect(screen.queryByRole("dialog")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Review" }));
    const backdrop = screen.getByRole("dialog");
    fireEvent.click(backdrop);
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("RunsSkippedCard: dialog close paths and editor states", () => {
  const skip = {
    employee: "Asha V",
    userId: "u-a",
    reason: "missing_join_date" as const,
    detail: "No joining date on file",
  };

  it("closes the review dialog from Close, Esc and the backdrop", async () => {
    renderRoutedElement([
      {
        path: "*",
        element: (
          <RunsSkippedCard
            run={runWith({
              skips: [{ ...skip, reason: "never_enrolled" as const }],
              offCycle: { staged: 0, applied: 0, orphaned: [] },
            })}
            members={[asha]}
            locked={false}
            readOnly={false}
            isOwner
          />
        ),
      },
    ]);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Review" }));
      await Promise.resolve();
    });
    await act(async () => {
      fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Close" }));
      await Promise.resolve();
    });
    expect(screen.queryByRole("dialog")).toBeNull();

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Review" }));
      await Promise.resolve();
    });
    const dialog = screen.getByRole("dialog");
    const cancel = new Event("cancel", { cancelable: true });
    await act(async () => {
      fireEvent(dialog, cancel);
      await Promise.resolve();
    });
    expect(cancel.defaultPrevented).toBe(true);
    expect(screen.queryByRole("dialog")).toBeNull();

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Review" }));
      await Promise.resolve();
    });
    await act(async () => {
      fireEvent.click(screen.getByRole("dialog"));
      await Promise.resolve();
    });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("says the record could not be found when the employment read returns not-found", async () => {
    renderRoutedElement([
      {
        path: "/",
        element: (
          <RunsSkippedCard
            run={runWith({ skips: [skip], offCycle: { staged: 0, applied: 0, orphaned: [] } })}
            members={[asha]}
            locked={false}
            readOnly={false}
            isOwner
          />
        ),
      },
      {
        path: "/admin/company/employees/employment",
        loader: async () => ({ state: "not-found" }),
        action: async () => ({ state: "not-found" }),
      },
    ]);
    fireEvent.click(screen.getByRole("button", { name: "Review" }));

    expect(await screen.findByText("This employee’s record could not be found")).toBeTruthy();
  });

  it("shows a refused joining-date save inline", async () => {
    renderRoutedElement([
      {
        path: "/",
        element: (
          <RunsSkippedCard
            run={runWith({ skips: [skip], offCycle: { staged: 0, applied: 0, orphaned: [] } })}
            members={[asha]}
            locked={false}
            readOnly={false}
            isOwner
          />
        ),
      },
      {
        path: "/admin/company/employees/employment",
        loader: async () => ({
          state: "ok",
          employment: {
            userId: "u-a",
            employeeCode: "E-u-a",
            joinDate: null,
            exitDate: null,
            pan: null,
            dateOfBirth: null,
            fatherName: null,
            motherName: null,
            spouseName: null,
            pfAccountNumber: null,
            uanNumber: null,
            esiNumber: null,
            designation: null,
            department: null,
            bankAccountNumber: null,
            ifscCode: null,
            bankName: null,
          },
        }),
        action: async () => ({
          state: "error",
          message: "The joining date cannot be after the leaving date.",
        }),
      },
    ]);
    fireEvent.click(screen.getByRole("button", { name: "Review" }));
    const date = await screen.findByLabelText("Joining date for Asha V");
    fireEvent.change(date, { target: { value: "2026-11-01" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "The joining date cannot be after the leaving date.",
    );
  });
});

describe("RunsPanel: failed reads", () => {
  it("renders the shared load-failed line when the month status is unavailable", () => {
    renderRouted(
      <RunsPanel
        month="2026-11"
        salaryMonth="2026-11"
        viewingOther={false}
        isOwner
        monthStatus={{ ok: false }}
        run={null}
        runStale={false}
        history={[]}
        lock={{ ok: true, data: null }}
        members={{ ok: true, data: [] as MemberRow[] }}
        overrides={{ ok: true, data: [] }}
      />,
    );
    expect(screen.getByText("We could not load the salary details.")).toBeTruthy();
  });
});
