import { describe, expect, it } from "bun:test";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { jsonResponse, sentRequests, setRespond } from "../testing/fetchMock";
import {
  lastSent,
  offCycleRow,
  payroll,
  payrollStandard,
  renderPayrollAt,
  runRow,
  setUpPayrollPageTests,
} from "../testing/payrollPageKit";
import type { LockView } from "../features/admin/payrollRunApi";

setUpPayrollPageTests();

// The console access check and the payroll loaders both answer before the page
// paints; under a loaded host the 1s Testing Library default flakes. Explicit
// async waits keep failures visible.
const ASYNC_WAIT = { timeout: 5000 } as const;

function findText(
  matcher: Parameters<typeof screen.findByText>[0],
  options?: Parameters<typeof screen.findByText>[1],
  waitOptions?: Parameters<typeof screen.findByText>[2],
): ReturnType<typeof screen.findByText> {
  return screen.findByText(matcher, options, { ...ASYNC_WAIT, ...waitOptions });
}

function findAllText(
  matcher: Parameters<typeof screen.findAllByText>[0],
  options?: Parameters<typeof screen.findAllByText>[1],
  waitOptions?: Parameters<typeof screen.findAllByText>[2],
): ReturnType<typeof screen.findAllByText> {
  return screen.findAllByText(matcher, options, { ...ASYNC_WAIT, ...waitOptions });
}

function findRole(
  role: Parameters<typeof screen.findByRole>[0],
  options?: Parameters<typeof screen.findByRole>[1],
  waitOptions?: Parameters<typeof screen.findByRole>[2],
): ReturnType<typeof screen.findByRole> {
  return screen.findByRole(role, options, { ...ASYNC_WAIT, ...waitOptions });
}

const G_ROW = runRow({
  month: "2026-11",
  summary: {
    month: "2026-11",
    employees: 5,
    payslips: 5,
    skips: [
      {
        employee: "Chitra D",
        reason: "missing_join_date",
        detail:
          "no joining date on the employment record — set it in the employee profile and run again",
      },
    ],
    warnings: ["Asha V: no PAN on the employment record"],
    offCycle: { staged: 1, applied: 1, orphaned: [] },
    recovery: { outstandingBefore: "2646.15", outstandingAfter: "0.00", raisedThisRun: "2646.15" },
  },
});

describe("Payroll: the runs tab", () => {
  it("renders the month's facts and the BE's blocked reason as display copy", async () => {
    payroll.monthStatus = {
      ...payroll.monthStatus,
      canRun: false,
      runBlockedReason: "You can run December from 1 January",
      lastRunDivisor: null,
    };
    renderPayrollAt("/admin/company/payroll?tab=runs");
    await findText(/Daily salary calculation/);
    expect(screen.getByText(/Daily salary calculation/)).toHaveTextContent("26 days");
    expect(screen.getByRole("link", { name: "Change" }).getAttribute("href")).toBe(
      "/admin/company/payroll?tab=structures",
    );
    // canRun false shows the backend's reason in place of the button.
    expect(screen.getByText("You can run December from 1 January")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Calculate salary" })).toBeNull();
    // D16: the blocked reason explains, so the loose-ends block stays away.
    expect(screen.queryByText("Before you calculate")).toBeNull();
  });

  it("lists the loose ends before a first run, and hides them once the month is run", async () => {
    payroll.monthStatus = {
      ...payroll.monthStatus,
      pendingLeaveRequests: 1,
      missingCheckouts: 2,
    };
    renderPayrollAt("/admin/company/payroll?tab=runs");
    await findText("Before you calculate");
    expect(screen.getByText("1 pending leave request")).toBeTruthy();
    expect(screen.getByText("2 days with a missing check-out")).toBeTruthy();
    expect(screen.queryByText("No pending leave requests")).toBeNull();
  });

  it("hides the loose ends after the month's run is completed", async () => {
    payroll.runs.history = [G_ROW];
    payroll.monthStatus = {
      ...payroll.monthStatus,
      pendingLeaveRequests: 2,
      missingCheckouts: 1,
    };
    renderPayrollAt("/admin/company/payroll?tab=runs");
    await findText("Payslips created");
    expect(screen.queryByText("Before you calculate")).toBeNull();
    expect(screen.queryByText(/pending leave request/)).toBeNull();
  });

  it("renders the completed summary exactly as the BE built it", async () => {
    payroll.runs.history = [G_ROW];
    renderPayrollAt("/admin/company/payroll?tab=runs");
    await findText("Payslips created");
    expect(screen.getAllByText("5").length).toBeGreaterThan(0);
    expect(screen.getByText("No joining date")).toBeTruthy();
    // The BE's sentence for a skipped employee lives in the fix queue now.
    const skippedStrip = screen.getByText("Employees left out").closest("section") as HTMLElement;
    fireEvent.click(within(skippedStrip).getByRole("button", { name: /Review/ }));
    const queue = screen.getByRole("dialog");
    expect(within(queue).getByText(/no joining date on the employment record/)).toBeTruthy();
    // Run warnings stay on the page as Important Messages.
    expect(screen.getByText(/no PAN on the employment record/)).toBeTruthy();
    expect(screen.getAllByText("₹2,646.15").length).toBeGreaterThan(0);
    expect(screen.getByText(/in payslips/)).toBeTruthy();
  });

  it("keeps run warnings as a strip, with every sentence one dialog away", async () => {
    payroll.runs.history = [
      runRow({
        month: "2026-11",
        summary: {
          ...(G_ROW.summary as NonNullable<typeof G_ROW.summary>),
          warnings: [
            "Asha V: no PAN on the employment record",
            "Bunty R: no ESI number on the employment record — ESI is not deducted",
            "Meera J: no bank account on the employment record",
          ],
        },
      }),
    ];
    renderPayrollAt("/admin/company/payroll?tab=runs");
    await findText("Payslips created");

    const strip = screen.getByText("Important messages").closest("section") as HTMLElement;
    expect(within(strip).getByText("3")).toBeInTheDocument();
    // The first line stays in sight; the rest wait in the dialog.
    expect(within(strip).getByText(/no PAN on the employment record/)).toBeInTheDocument();
    expect(screen.queryByText(/no bank account on the employment record/)).toBeNull();

    fireEvent.click(within(strip).getByRole("button", { name: /Review/ }));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText(/no PAN on the employment record/)).toBeInTheDocument();
    expect(within(dialog).getByText(/no ESI number on the employment record/)).toBeInTheDocument();
    expect(
      within(dialog).getByText(/no bank account on the employment record/),
    ).toBeInTheDocument();

    // The name links to the profile, the note carries a category chip, and a
    // name that does not match exactly one member stays text.
    expect(within(dialog).getByRole("link", { name: "Asha V" })).toHaveAttribute(
      "href",
      "/admin/company/employees/u-a",
    );
    expect(within(dialog).getByText("Tax")).toBeInTheDocument();
    expect(within(dialog).getByText("ESI")).toBeInTheDocument();
    expect(within(dialog).getByText("Payment")).toBeInTheDocument();
    expect(within(dialog).queryByRole("link", { name: "Meera J" })).toBeNull();
  });

  it("renders the zero-employee completion as its own line, not an error", async () => {
    payroll.runs.history = [
      runRow({
        month: "2026-11",
        summary: {
          month: "2026-11",
          employees: 0,
          payslips: 0,
          skips: [],
          warnings: [],
          offCycle: { staged: 0, applied: 0, orphaned: [] },
          recovery: { outstandingBefore: "0.00", outstandingAfter: "0.00", raisedThisRun: "0.00" },
          status: "no_employees",
        },
      }),
    ];
    renderPayrollAt("/admin/company/payroll?tab=runs");
    await findText(/This month.s calculation found no employees/);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("triggers the run with the exact body and shows the BE's refusal verbatim", async () => {
    payroll.refusals = {
      "POST /payroll/runs": {
        status: 422,
        body: {
          error_code: "VALIDATION_ERROR",
          message:
            "the 2026-11 run opens on day 25 of the month (the attendance cut-off) — today is day 12",
        },
      },
    };
    renderPayrollAt("/admin/company/payroll?tab=runs&month=2026-11");
    await findRole("button", { name: "Calculate salary" });
    fireEvent.click(screen.getByRole("button", { name: "Calculate salary" }));
    await findText(/opens on day 25 of the month/);
    const sent = lastSent("/payroll/runs", "POST");
    expect(sent.body).toEqual({ month: "2026-11" });
  });

  it("asks before a re-run replaces the month's slips, then posts on the confirm", async () => {
    payroll.runs.history = [
      runRow({ month: "2026-11", status: "failed", errorMessage: "the run stopped" }),
    ];
    renderPayrollAt("/admin/company/payroll?tab=runs&month=2026-11");
    const again = await findRole("button", { name: "Calculate again" });
    fireEvent.click(again);
    // The first press only asks — in a modal, with the scene and the wording.
    const ask = screen.getByRole("dialog");
    expect(within(ask).getByText(/replaces this month.s payslips/i)).toBeTruthy();
    expect(ask.querySelector('svg[viewBox="0 0 340 300"]')).not.toBeNull();
    expect(sentRequests().some((r) => r.url.includes("/payroll/runs") && r.method === "POST")).toBe(
      false,
    );
    fireEvent.click(screen.getByRole("button", { name: "Yes, calculate again" }));
    await waitFor(
      () => expect(lastSent("/payroll/runs", "POST").body).toEqual({ month: "2026-11" }),
      ASYNC_WAIT,
    );
  });

  it("asks before a completed month is calculated again", async () => {
    payroll.runs.history = [runRow({ month: "2026-11", status: "completed" })];
    renderPayrollAt("/admin/company/payroll?tab=runs&month=2026-11");
    fireEvent.click(await findRole("button", { name: "Calculate again" }));
    expect(screen.getByText(/replaces this month.s payslips/i)).toBeTruthy();
    expect(sentRequests().some((r) => r.url.includes("/payroll/runs") && r.method === "POST")).toBe(
      false,
    );
  });

  it("keeps the month's slips when the confirm is declined", async () => {
    payroll.runs.history = [
      runRow({ month: "2026-11", status: "failed", errorMessage: "the run stopped" }),
    ];
    renderPayrollAt("/admin/company/payroll?tab=runs&month=2026-11");
    fireEvent.click(await findRole("button", { name: "Calculate again" }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Cancel" }));
    expect(await findRole("button", { name: "Calculate again" })).toBeTruthy();
    expect(sentRequests().some((r) => r.url.includes("/payroll/runs") && r.method === "POST")).toBe(
      false,
    );
  });

  it("shows the in-flight state with a refresh, the reclaim affordance, and fires nothing", async () => {
    payroll.runs.history = [runRow({ month: "2026-11", status: "running", finishedAt: null })];
    renderPayrollAt("/admin/company/payroll?tab=runs");
    // The same run shows in the month card, the run card and the history —
    // one pill each.
    expect((await findAllText("In progress")).length).toBe(2);
    expect(screen.getByRole("button", { name: "Refresh" })).toBeTruthy();
    // The re-post is the BE's reclaim (idempotent while genuinely running),
    // so the run form stays reachable during a run.
    expect(screen.getByRole("button", { name: "Calculate again" })).toBeTruthy();
    const posts = sentRequests().filter((r) => r.method === "POST");
    expect(posts.length).toBe(0);
  });

  it("offers the reclaiming re-run for a stale running row", async () => {
    const staleStarted = new Date(Date.now() - 20 * 60 * 1000).toISOString();
    payroll.runs.history = [
      runRow({ month: "2026-11", status: "running", startedAt: staleStarted, finishedAt: null }),
    ];
    renderPayrollAt("/admin/company/payroll?tab=runs&month=2026-11");
    await findText(/may have stopped working/);
    expect(screen.getByRole("button", { name: "Calculate again" })).toBeTruthy();
  });

  it("sends the month on the 202-queued trigger and shows the queued run", async () => {
    const queued = runRow({
      month: "2026-11",
      status: "queued",
      startedAt: null,
      finishedAt: null,
    });
    payroll.refusals = {
      "POST /payroll/runs": { status: 202, body: queued as unknown as Record<string, unknown> },
    };
    renderPayrollAt("/admin/company/payroll?tab=runs&month=2026-11");
    fireEvent.click(await findRole("button", { name: "Calculate salary" }));
    // Seed before the revalidation reads — the fake answers the POST
    // synchronously, so the follow-up GETs are the first thing that runs
    // after the click block.
    payroll.runs.history = [queued];
    await waitFor(() => {
      const sent = lastSent("/payroll/runs", "POST");
      expect(sent.body).toEqual({ month: "2026-11" });
    }, ASYNC_WAIT);
    // The revalidation reads the seeded history — the queued run renders in
    // the month card, the run card and the history.
    expect((await findAllText("Waiting to start")).length).toBe(2);
  });

  it("renders the chosen month's failed run in plain English, never the BE's message", async () => {
    payroll.runs.history = [
      runRow({
        month: "2026-11",
        status: "failed",
        errorMessage: "the run executor stopped before finishing — re-run to retry",
      }),
    ];
    renderPayrollAt("/admin/company/payroll?tab=runs&month=2026-11");
    await findText("Salary calculation failed");
    // The raw failure string is written for developers; the owner gets copy.
    expect(screen.getByText(/We could not finish this salary calculation/)).toBeTruthy();
    expect(screen.queryByText(/the run executor stopped before finishing/)).toBeNull();
    expect(screen.getByRole("button", { name: "Calculate again" })).toBeTruthy();
  });

  it("renders the runs tab's failed reads as one retry line", async () => {
    payroll.refusals = {
      "GET /payroll/months/current": {
        status: 500,
        body: { error_code: "INTERNAL_ERROR", message: "boom" },
      },
    };
    renderPayrollAt("/admin/company/payroll?tab=runs");
    // A failed salary-month read leaves the month unknown, so the tab takes
    // its failed state — one retry line, never a guessed month.
    await findText(/This page could not load/);
    expect(screen.getByRole("alert")).toBeTruthy();
  });

  it("locks through the confirm dialog and renders the BE's confirmation verbatim", async () => {
    const lock: LockView = {
      month: "2026-11",
      lockedAt: "2026-11-25T04:00:00.000Z",
      lockedBy: "u-owner",
      confirmation: {
        statement:
          "You cannot make any changes to salary, deductions or attendance for this month.",
        permanence:
          "Once the month is locked, it cannot be opened again. You cannot run the salary again or change any payslip.",
        remedy:
          "If anything is missed, you can add it to the next month's salary. It will be paid along with the next month's salary.",
        stagedOffCycleLines: [],
      },
    };
    payroll.runs.history = [G_ROW];
    renderPayrollAt("/admin/company/payroll?tab=runs");
    await findRole("button", { name: "Lock" });
    // The page sits idle here — seed the post-lock world BEFORE the submit:
    // the POST answers the BE's 200 LockView, and the revalidation GETs find
    // the locked month. (Seeding after the click races the fake's answer.)
    payroll.refusals = {
      "POST /months/2026-11/lock": {
        status: 200,
        body: lock as unknown as Record<string, unknown>,
      },
    };
    payroll.runs.lock = lock;
    // The real backend moves the salary month on once November locks.
    payroll.monthStatus = {
      ...payroll.monthStatus,
      locked: true,
      runnableMonth: "2026-12",
    };
    fireEvent.click(screen.getByRole("button", { name: "Lock" }));
    const dialog = screen.getByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Lock permanently" }));
    await waitFor(() => {
      const sent = lastSent("/payroll/months/2026-11/lock", "POST");
      expect(sent.body).toEqual({});
    }, ASYNC_WAIT);
    // After the save the action lands on the locked month (D15): the loader
    // refetches, the locked chip and its time render, and the page offers the
    // way back to the new salary month.
    expect(await findRole("button", { name: "What the lock means" })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Locked on/ })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Back to December 2026" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Calculate salary" })).toBeNull();
    expect(screen.queryByRole("dialog")).toBeNull();
    // The explanation behind the info icon is the BE's own three sentences.
    fireEvent.click(screen.getByRole("button", { name: "What the lock means" }));
    const info = screen.getByRole("dialog");
    expect(
      within(info).getByText(/You cannot make any changes to salary, deductions or attendance/),
    ).toBeTruthy();
    expect(within(info).getByText(/it cannot be opened again/)).toBeTruthy();
    expect(within(info).getByText(/paid along with the next month's salary/)).toBeTruthy();
  });

  it("replaces the Lock button with the backend's own reason for the owner", async () => {
    payroll.runs.history = [G_ROW];
    payroll.monthStatus = {
      ...payroll.monthStatus,
      canLock: false,
      lockBlockedReason: "This month has not ended yet.",
    };
    renderPayrollAt("/admin/company/payroll?tab=runs");
    await findText("This month has not ended yet.");
    expect(screen.queryByRole("button", { name: "Lock" })).toBeNull();
    // The month is still finished, so its summary stays.
    expect(screen.getByText("Payslips created")).toBeTruthy();
  });

  it("tells a second admin who can lock, from the backend's owner name", async () => {
    setRespond((url) => {
      if (new URL(url, "http://localhost").pathname.endsWith("/users/me")) {
        return jsonResponse({
          id: "u-admin",
          role: "company_admin",
          name: "Priya Nair",
          platformAdmin: false,
          email: null,
          countryCode: "+91",
          phoneNumber: "9900000002",
          employeeCode: null,
          status: "active",
          isOwner: false,
        });
      }
      return payrollStandard(url);
    });
    payroll.runs.history = [G_ROW];
    payroll.monthStatus = {
      ...payroll.monthStatus,
      canLock: false,
      lockBlockedReason: "Only the company owner can approve or lock salary.",
    };
    renderPayrollAt("/admin/company/payroll?tab=runs");

    expect(await findText("Only Ravi Kumar can lock this month")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Lock" })).toBeNull();
    // The heading pill follows the real owner flag (D10), not the role value.
    expect(screen.getAllByText("Admin").length).toBeGreaterThan(0);
  });

  it("shows the backend's lock reason when the company has no owner name", async () => {
    setRespond((url) => {
      if (new URL(url, "http://localhost").pathname.endsWith("/users/me")) {
        return jsonResponse({
          id: "u-admin",
          role: "company_admin",
          name: "Priya Nair",
          platformAdmin: false,
          email: null,
          countryCode: "+91",
          phoneNumber: "9900000002",
          employeeCode: null,
          status: "active",
          isOwner: false,
        });
      }
      return payrollStandard(url);
    });
    payroll.runs.history = [G_ROW];
    payroll.monthStatus = {
      ...payroll.monthStatus,
      canLock: false,
      ownerName: "",
      lockBlockedReason: "Only the company owner can approve or lock salary.",
    };
    renderPayrollAt("/admin/company/payroll?tab=runs");

    expect(await findText("Only the company owner can approve or lock salary.")).toBeTruthy();
    // Never "Only  can lock this month".
    expect(screen.queryByText(/^Only\s+can lock/)).toBeNull();
  });

  it("opens a past month read-only, with a way back and no run or lock controls", async () => {
    payroll.runs.history = [runRow({ month: "2026-10" })];
    renderPayrollAt("/admin/company/payroll?tab=runs&month=2026-10");

    // The page's month is October, the salary month is still November.
    await findText("October 2026", { selector: "h2" });
    const back = screen.getByRole("link", { name: "Back to November 2026" });
    expect(back.getAttribute("href")).toBe("/admin/company/payroll?tab=runs");
    expect(screen.queryByRole("button", { name: "Calculate salary" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Calculate again" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Lock" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Modify deductions" })).toBeNull();
    // The reminder and loose ends are about the salary month, not this one.
    expect(screen.queryByText(/Calculate salary for November 2026/)).toBeNull();
    expect(screen.queryByText("Before you calculate")).toBeNull();
  });

  it("shows the divisor-changed notice when the run and the setting differ", async () => {
    payroll.runs.history = [G_ROW];
    payroll.monthStatus = {
      ...payroll.monthStatus,
      divisorConvention: "fixed-30",
      lastRunDivisor: "fixed-26",
    };
    renderPayrollAt("/admin/company/payroll?tab=runs");
    await findText(/The daily salary basis changed/);
  });

  it("hides the divisor-changed notice when the run used the current setting", async () => {
    payroll.runs.history = [G_ROW];
    payroll.monthStatus = {
      ...payroll.monthStatus,
      divisorConvention: "fixed-30",
      lastRunDivisor: "fixed-30",
    };
    renderPayrollAt("/admin/company/payroll?tab=runs");
    await findText("Payslips created");
    expect(screen.queryByText(/The daily salary basis changed/)).toBeNull();
  });

  it("hides the divisor-changed notice while a run is still going", async () => {
    // An in-flight run has no last divisor yet; the notice is about a
    // completed run's slips, never a live one.
    payroll.runs.history = [runRow({ month: "2026-11", status: "running", finishedAt: null })];
    payroll.monthStatus = {
      ...payroll.monthStatus,
      divisorConvention: "fixed-30",
      lastRunDivisor: null,
    };
    renderPayrollAt("/admin/company/payroll?tab=runs");
    await findAllText("In progress");
    expect(screen.queryByText(/The daily salary basis changed/)).toBeNull();
  });

  it("posts one lock on a double click", async () => {
    // The confirm button disables while the action runs; the first lock is
    // held here so the second click meets a disabled button.
    const held = new Promise<Response>(() => {});
    payroll.runs.history = [G_ROW];
    renderPayrollAt("/admin/company/payroll?tab=runs");
    await findRole("button", { name: "Lock" });
    setRespond((url) => {
      if (url.includes("/payroll/months/2026-11/lock")) return held;
      return payrollStandard(url);
    });

    fireEvent.click(screen.getByRole("button", { name: "Lock" }));
    const dialog = screen.getByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Lock permanently" }));

    const locking = await within(dialog).findByRole(
      "button",
      { name: "Locking…" },
      { timeout: 5000 },
    );
    await waitFor(() => expect(locking).toBeDisabled(), ASYNC_WAIT);
    fireEvent.click(locking);

    const posts = sentRequests().filter(
      (r) => r.url.includes("/payroll/months/2026-11/lock") && r.method === "POST",
    );
    expect(posts.length).toBe(1);
  });

  it("shows the overdue notice on the Salary Runs page for everyone", async () => {
    payroll.monthStatus = { ...payroll.monthStatus, reminderPhase: "overdue" };
    renderPayrollAt("/admin/company/payroll?tab=runs");
    const alert = await findRole("alert");
    expect(alert).toHaveTextContent(
      "Wages for November 2026 are overdue. Pay employees by the 7th of the next month.",
    );
  });

  // 28-15 changed this requirement: extra payments moved to their own tab,
  // so the Runs tab no longer lists them — it says when staged ones wait.
  it("says staged extra payments wait for the run, and lists none of them", async () => {
    payroll.runs.offCycleLines = [offCycleRow({})];
    payroll.monthStatus = { ...payroll.monthStatus, stagedExtras: { count: 2, notInLastRun: 0 } };
    renderPayrollAt("/admin/company/payroll?tab=runs");
    await findText(/2 extra payments staged for/);
    expect(screen.queryByText("Festival bonus")).toBeNull();
    const link = screen.getByRole("link", { name: "See extra payments" });
    expect(link.getAttribute("href")).toContain("tab=extras");
  });

  it("counts only the lines added after the run, and points at the tab", async () => {
    payroll.runs.history = [G_ROW];
    payroll.monthStatus = { ...payroll.monthStatus, stagedExtras: { count: 2, notInLastRun: 2 } };
    renderPayrollAt("/admin/company/payroll?tab=runs");
    await findText(/2 extra payments added after November 2026 was calculated/);
    expect(screen.getByText(/Calculate November 2026 again to include them/)).toBeTruthy();
  });

  it("names the lines the last run skipped instead of calling them added after", async () => {
    payroll.runs.history = [G_ROW];
    payroll.monthStatus = { ...payroll.monthStatus, stagedExtras: { count: 4, notInLastRun: 0 } };
    renderPayrollAt("/admin/company/payroll?tab=runs");
    await findText(
      /4 extra payments for November 2026 were skipped in the last salary calculation/,
    );
    expect(screen.queryByText(/added after/)).toBeNull();
  });

  it("says both when some were added after the run and others were skipped", async () => {
    payroll.runs.history = [G_ROW];
    payroll.monthStatus = { ...payroll.monthStatus, stagedExtras: { count: 5, notInLastRun: 1 } };
    renderPayrollAt("/admin/company/payroll?tab=runs");
    await findText(
      /5 extra payments for November 2026 are not in the last salary calculation: 1 added after it was calculated and 4 skipped/,
    );
  });

  it("says '1 extra payment… was skipped' for a single skipped line", async () => {
    payroll.runs.history = [G_ROW];
    payroll.monthStatus = { ...payroll.monthStatus, stagedExtras: { count: 1, notInLastRun: 0 } };
    renderPayrollAt("/admin/company/payroll?tab=runs");
    await findText(/1 extra payment for November 2026 was skipped in the last salary calculation/);
  });

  it("counts the summary's not-included lines from the orphaned list, not every staged line", async () => {
    payroll.runs.history = [
      runRow({
        month: "2026-11",
        summary: {
          month: "2026-11",
          employees: 5,
          payslips: 3,
          skips: [],
          warnings: [],
          offCycle: {
            staged: 7,
            applied: 3,
            orphaned: [
              { employee: "Asha V", label: "Bonus", amount: "100.00" },
              { employee: "Ravi K", label: "Arrears", amount: "200.00" },
              { employee: "Meera J", label: "Advance", amount: "-500.00" },
              { employee: "Kiran R", label: "Skip test", amount: "100.00" },
            ],
          },
          recovery: { outstandingBefore: "0.00", outstandingAfter: "0.00", raisedThisRun: "0.00" },
        },
      }),
    ];
    renderPayrollAt("/admin/company/payroll?tab=runs");
    await findText(/in payslips, 4 left out \(see below\)/);
    expect(screen.queryByText(/7 left out/)).toBeNull();
  });

  it("lists the run history with statuses and month links", async () => {
    payroll.runs.history = [
      G_ROW,
      runRow({
        month: "2026-10",
        status: "failed",
        errorMessage: "the run executor stopped before finishing — re-run to retry",
      }),
    ];
    renderPayrollAt("/admin/company/payroll?tab=runs");
    await findRole("heading", { name: "History" });
    expect(screen.getByText("Failed")).toBeTruthy();
    // Month labels read in words now (28-5), and a past month keeps its link.
    const octoberLink = screen.getByRole("link", { name: "October 2026" });
    expect(octoberLink.getAttribute("href")).toBe("/admin/company/payroll?tab=runs&month=2026-10");
  });

  it("links only the latest run of a month and puts the Locked chip on it", async () => {
    payroll.runs.history = [
      runRow({ id: "oct-new", month: "2026-10", monthLocked: true }),
      runRow({ id: "oct-old", month: "2026-10", monthLocked: true }),
      runRow({ id: "sep", month: "2026-09", monthLocked: false }),
    ];
    renderPayrollAt("/admin/company/payroll?tab=runs");
    await findRole("heading", { name: "History" });
    // One row per month: one October link, the older run folded away behind
    // the toggle (it stays in the DOM so the block can unfold in place).
    expect(screen.getAllByRole("link", { name: "October 2026" })).toHaveLength(1);
    const fold = document.querySelector("[data-open]") as HTMLElement;
    expect(fold.getAttribute("data-open")).toBe("false");
    const toggle = screen.getByRole("button", { name: "Show 1 earlier run for October 2026" });
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(toggle);
    // The month's newest run is #2, so the one behind the toggle is #1 — and
    // the whole history is visible, so it can say it was the first.
    expect(fold.getAttribute("data-open")).toBe("true");
    expect(screen.getByText("Run #1")).toBeTruthy();
    expect(screen.getAllByText("Initial calculation")).toHaveLength(1);
    expect(screen.getByRole("button", { name: "Hide earlier runs for October 2026" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Hide earlier runs for October 2026" }));
    expect(fold.getAttribute("data-open")).toBe("false");
    // The month is locked, so the chip shows once, on the latest run only.
    expect(screen.getAllByText("Locked")).toHaveLength(1);
    // An unlocked month has no chip.
    expect(screen.getByRole("link", { name: "September 2026" })).toBeTruthy();
    // A month with a single run has no toggle.
    expect(screen.getAllByRole("button", { name: /earlier run/ })).toHaveLength(1);
  });

  it("shows an open month with no lock chip", async () => {
    payroll.runs.history = [G_ROW];
    payroll.monthStatus = { ...payroll.monthStatus, locked: false };
    renderPayrollAt("/admin/company/payroll?tab=runs");
    await findText("Payslips created");
    expect(screen.queryByText("Locked")).toBeNull();
    expect(screen.queryByText("Open")).toBeNull();
    // An unlocked month never asks for its lock view, so the BE's documented
    // 404 never appears in the network log.
    expect(
      sentRequests().some(
        (r) =>
          r.method === "GET" && /\/payroll\/months\/[\d-]+\/lock$/.test(new URL(r.url).pathname),
      ),
    ).toBe(false);
  });

  it("marks a locked month with the lock chip", async () => {
    payroll.runs.history = [G_ROW];
    payroll.monthStatus = { ...payroll.monthStatus, locked: true };
    renderPayrollAt("/admin/company/payroll?tab=runs");
    expect((await findAllText(/Locked/)).length).toBeGreaterThan(0);
    expect(screen.queryByText("Open")).toBeNull();
    expect(screen.queryByRole("button", { name: "Lock" })).toBeNull();
  });

  it("says why a typed override amount cannot be saved, then stops saying it", async () => {
    renderPayrollAt("/admin/company/payroll?tab=deductions");
    fireEvent.click(await findRole("button", { name: "Modify deductions" }));
    const dialog = screen.getByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Employee" }));
    fireEvent.click(screen.getByRole("option", { name: /Asha V/ }));

    // At rest there is no helper line: the field is quiet until it matters.
    expect(screen.queryByText(/up to 2 decimal places/)).toBeNull();

    const amount = within(dialog).getByLabelText("Amount per month");
    // Three decimals cannot be normalized, so Save is disabled — and a
    // disabled control says why.
    fireEvent.change(amount, { target: { value: "12000.555" } });
    expect(screen.getByText("Enter an amount with up to 2 decimal places.")).toBeTruthy();
    expect(
      (within(dialog).getByRole("button", { name: "Save changes" }) as HTMLButtonElement).disabled,
    ).toBe(true);

    fireEvent.change(amount, { target: { value: "12000.55" } });
    expect(screen.queryByText(/up to 2 decimal places/)).toBeNull();
  });

  it("saves the override with the acknowledgment and shows the BE's refusal verbatim", async () => {
    payroll.refusals = {
      "PUT /run-override": {
        status: 422,
        body: {
          error_code: "VALIDATION_ERROR",
          message: "the override amount cannot be zero — enter what the run should pay instead",
        },
      },
    };
    renderPayrollAt("/admin/company/payroll?tab=deductions");
    fireEvent.click(await findRole("button", { name: "Modify deductions" }));
    const dialog = screen.getByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Employee" }));
    fireEvent.click(screen.getByRole("option", { name: /Asha V/ }));
    fireEvent.change(within(dialog).getByLabelText("Amount per month"), {
      target: { value: "12000.50" },
    });
    // The acknowledgment gates the save.
    const save = (): HTMLButtonElement =>
      within(dialog).getByRole("button", { name: "Save changes" }) as HTMLButtonElement;
    expect(save().disabled).toBe(true);
    fireEvent.click(within(dialog).getByLabelText(/company must make up any difference/));
    expect(save().disabled).toBe(false);
    fireEvent.click(save());
    expect(await findText(/the override amount cannot be zero/)).toBeTruthy();
    // The failure speaks through the toast layer; the form stays open.
    expect(screen.getByRole("alert")).toHaveTextContent(/cannot be zero/);
    expect(screen.getByRole("dialog")).toBeTruthy();
    await waitFor(() => {
      const sent = lastSent("/run-override", "PUT");
      expect(sent.body).toEqual({
        month: "2026-11",
        field: "pf_employee",
        amount: "12000.50",
        acknowledgedLiability: true,
      });
    }, ASYNC_WAIT);
  });

  it("saves the override and shows the saved note", async () => {
    renderPayrollAt("/admin/company/payroll?tab=deductions");
    fireEvent.click(await findRole("button", { name: "Modify deductions" }));
    const dialog = screen.getByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Employee" }));
    fireEvent.click(screen.getByRole("option", { name: /Asha V/ }));
    fireEvent.change(within(dialog).getByLabelText("Amount per month"), {
      target: { value: "12000.50" },
    });
    fireEvent.click(within(dialog).getByLabelText(/company must make up any difference/));
    fireEvent.click(within(dialog).getByRole("button", { name: "Save changes" }));
    await findText("PF amount saved for November 2026.");
    // The dialog stays where it is — only the toast reports the outcome.
    expect(screen.getByRole("dialog")).toBeTruthy();
    const sent = lastSent("/run-override", "PUT");
    expect(sent.body).toEqual({
      month: "2026-11",
      field: "pf_employee",
      amount: "12000.50",
      acknowledgedLiability: true,
    });
  });

  it("offers the ESI employee share and sends esi_employee", async () => {
    renderPayrollAt("/admin/company/payroll?tab=deductions");
    fireEvent.click(await findRole("button", { name: "Modify deductions" }));
    const dialog = screen.getByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Employee" }));
    fireEvent.click(screen.getByRole("option", { name: /Asha V/ }));
    const amountType = (): HTMLElement =>
      within(dialog).getByRole("button", { name: /Which amount do you want to change\?/ });
    fireEvent.click(amountType());
    fireEvent.click(within(dialog).getByRole("option", { name: "ESI – Employee's Share" }));
    expect(amountType()).toHaveTextContent("ESI – Employee's Share");
    fireEvent.change(within(dialog).getByLabelText("Amount per month"), {
      target: { value: "150.00" },
    });
    fireEvent.click(within(dialog).getByLabelText(/company must make up any difference/));
    fireEvent.click(within(dialog).getByRole("button", { name: "Save changes" }));
    await findText("ESI amount saved for November 2026.");
    expect(lastSent("/run-override", "PUT").body).toEqual({
      month: "2026-11",
      field: "esi_employee",
      amount: "150.00",
      acknowledgedLiability: true,
    });
  });
});
