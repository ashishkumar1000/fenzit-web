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
    await screen.findByText("Daily Salary Calculation");
    expect(screen.getByText("26 days")).toBeTruthy();
    // canRun false shows the backend's reason in place of the button.
    expect(screen.getByText("You can run December from 1 January")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Calculate Salary" })).toBeNull();
    // D16: the blocked reason explains, so the loose-ends block stays away.
    expect(screen.queryByText("Before you run")).toBeNull();
  });

  it("lists the loose ends before a first run, and hides them once the month is run", async () => {
    payroll.monthStatus = {
      ...payroll.monthStatus,
      pendingLeaveRequests: 1,
      missingCheckouts: 2,
    };
    renderPayrollAt("/admin/company/payroll?tab=runs");
    await screen.findByText("Before you run");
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
    await screen.findByText("Salary Calculation Summary");
    expect(screen.queryByText("Before you run")).toBeNull();
    expect(screen.queryByText(/pending leave request/)).toBeNull();
  });

  it("renders the completed summary exactly as the BE built it", async () => {
    payroll.runs.history = [G_ROW];
    renderPayrollAt("/admin/company/payroll?tab=runs");
    await screen.findByText("Salary Calculation Summary");
    expect(screen.getAllByText("5").length).toBeGreaterThan(0);
    expect(screen.getByText(/no joining date on the employment record/)).toBeTruthy();
    expect(screen.getByText("Joining Date Missing")).toBeTruthy();
    expect(screen.getByText(/no PAN on the employment record/)).toBeTruthy();
    expect(screen.getByText("₹2,646.15")).toBeTruthy();
    expect(screen.getByText(/1 included in salary slips/)).toBeTruthy();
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
    await screen.findByText(/No employees were included in this month's salary calculation/);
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
    await screen.findByRole("button", { name: "Calculate Salary" });
    fireEvent.click(screen.getByRole("button", { name: "Calculate Salary" }));
    await screen.findByText(/opens on day 25 of the month/);
    const sent = lastSent("/payroll/runs", "POST");
    expect(sent.body).toEqual({ month: "2026-11" });
  });

  it("asks before a re-run replaces the month's slips, then posts on the confirm", async () => {
    payroll.runs.history = [
      runRow({ month: "2026-11", status: "failed", errorMessage: "the run stopped" }),
    ];
    renderPayrollAt("/admin/company/payroll?tab=runs&month=2026-11");
    const again = await screen.findByRole("button", { name: "Calculate Again" });
    fireEvent.click(again);
    // The first press only asks: nothing was posted.
    expect(screen.getByText(/replaces this month.s salary slips/i)).toBeTruthy();
    expect(sentRequests().some((r) => r.url.includes("/payroll/runs") && r.method === "POST")).toBe(
      false,
    );
    fireEvent.click(screen.getByRole("button", { name: "Yes, calculate again" }));
    await waitFor(() =>
      expect(lastSent("/payroll/runs", "POST").body).toEqual({ month: "2026-11" }),
    );
  });

  it("asks before a completed month is calculated again", async () => {
    payroll.runs.history = [runRow({ month: "2026-11", status: "completed" })];
    renderPayrollAt("/admin/company/payroll?tab=runs&month=2026-11");
    fireEvent.click(await screen.findByRole("button", { name: "Calculate Again" }));
    expect(screen.getByText(/replaces this month.s salary slips/i)).toBeTruthy();
    expect(sentRequests().some((r) => r.url.includes("/payroll/runs") && r.method === "POST")).toBe(
      false,
    );
  });

  it("keeps the month's slips when the confirm is declined", async () => {
    payroll.runs.history = [
      runRow({ month: "2026-11", status: "failed", errorMessage: "the run stopped" }),
    ];
    renderPayrollAt("/admin/company/payroll?tab=runs&month=2026-11");
    fireEvent.click(await screen.findByRole("button", { name: "Calculate Again" }));
    fireEvent.click(screen.getByRole("button", { name: /Keep this month.s slips/ }));
    expect(await screen.findByRole("button", { name: "Calculate Again" })).toBeTruthy();
    expect(sentRequests().some((r) => r.url.includes("/payroll/runs") && r.method === "POST")).toBe(
      false,
    );
  });

  it("shows the in-flight state with a refresh, the reclaim affordance, and fires nothing", async () => {
    payroll.runs.history = [runRow({ month: "2026-11", status: "running", finishedAt: null })];
    renderPayrollAt("/admin/company/payroll?tab=runs");
    // The same run shows in the month card, the run card and the history —
    // one pill each.
    expect((await screen.findAllByText("In Progress")).length).toBe(3);
    expect(screen.getByRole("button", { name: "Refresh" })).toBeTruthy();
    // The re-post is the BE's reclaim (idempotent while genuinely running),
    // so the run form stays reachable during a run.
    expect(screen.getByRole("button", { name: "Calculate Again" })).toBeTruthy();
    const posts = sentRequests().filter((r) => r.method === "POST");
    expect(posts.length).toBe(0);
  });

  it("offers the reclaiming re-run for a stale running row", async () => {
    const staleStarted = new Date(Date.now() - 20 * 60 * 1000).toISOString();
    payroll.runs.history = [
      runRow({ month: "2026-11", status: "running", startedAt: staleStarted, finishedAt: null }),
    ];
    renderPayrollAt("/admin/company/payroll?tab=runs&month=2026-11");
    await screen.findByText(/may have stopped working/);
    expect(screen.getByRole("button", { name: "Calculate Again" })).toBeTruthy();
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
    fireEvent.click(await screen.findByRole("button", { name: "Calculate Salary" }));
    // Seed before the revalidation reads — the fake answers the POST
    // synchronously, so the follow-up GETs are the first thing that runs
    // after the click block.
    payroll.runs.history = [queued];
    await waitFor(() => {
      const sent = lastSent("/payroll/runs", "POST");
      expect(sent.body).toEqual({ month: "2026-11" });
    });
    // The revalidation reads the seeded history — the queued run renders in
    // the month card, the run card and the history.
    expect((await screen.findAllByText("Waiting to Start")).length).toBe(3);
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
    await screen.findByText("Salary Calculation Failed");
    // The raw failure string is written for developers; the owner gets copy.
    expect(screen.getByText(/We could not finish this salary calculation/)).toBeTruthy();
    expect(screen.queryByText(/the run executor stopped before finishing/)).toBeNull();
    expect(screen.getByRole("button", { name: "Calculate Again" })).toBeTruthy();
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
    await screen.findByText(/This page could not load/);
    expect(screen.getByRole("alert")).toBeTruthy();
  });

  it("locks through the confirm dialog and renders the BE's confirmation verbatim", async () => {
    const lock: LockView = {
      month: "2026-11",
      lockedAt: "2026-11-25T04:00:00.000Z",
      lockedBy: "u-owner",
      confirmation: {
        statement:
          "November 2026's payroll is now final — its payslips, deductions and attendance can no longer change",
        permanence: "A lock cannot be undone — there is no unlock.",
        remedy: "Corrections after a lock ride the next month's off-cycle lines.",
        stagedOffCycleLines: [],
      },
    };
    payroll.runs.history = [G_ROW];
    renderPayrollAt("/admin/company/payroll?tab=runs");
    await screen.findByRole("button", { name: "Lock This Month" });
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
    fireEvent.click(screen.getByRole("button", { name: "Lock This Month" }));
    const dialog = screen.getByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Lock Permanently" }));
    await waitFor(() => {
      const sent = lastSent("/payroll/months/2026-11/lock", "POST");
      expect(sent.body).toEqual({});
    });
    // After the save the action lands on the locked month (D15): the loader
    // refetches, the receipt renders read-only and the page offers the way
    // back to the new salary month.
    expect(
      (await screen.findAllByText(/its payslips, deductions and attendance can no longer change/))
        .length,
    ).toBeGreaterThan(0);
    expect(await screen.findByText("Month Locked")).toBeTruthy();
    expect(screen.getByText(/A lock cannot be undone/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Back to December 2026" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Calculate Salary" })).toBeNull();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("replaces the Lock button with the backend's own reason for the owner", async () => {
    payroll.runs.history = [G_ROW];
    payroll.monthStatus = {
      ...payroll.monthStatus,
      canLock: false,
      lockBlockedReason: "This month has not ended yet.",
    };
    renderPayrollAt("/admin/company/payroll?tab=runs");
    await screen.findByText("This month has not ended yet.");
    expect(screen.queryByRole("button", { name: "Lock This Month" })).toBeNull();
    // The month is still finished, so its summary stays.
    expect(screen.getByText("Salary Calculation Summary")).toBeTruthy();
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

    expect(await screen.findByText("Only Ravi Kumar can lock this month")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Lock This Month" })).toBeNull();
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

    expect(
      await screen.findByText("Only the company owner can approve or lock salary."),
    ).toBeTruthy();
    // Never "Only  can lock this month".
    expect(screen.queryByText(/^Only\s+can lock/)).toBeNull();
  });

  it("opens a past month read-only, with a way back and no run or lock controls", async () => {
    payroll.runs.history = [runRow({ month: "2026-10" })];
    renderPayrollAt("/admin/company/payroll?tab=runs&month=2026-10");

    // The page's month is October, the salary month is still November.
    await screen.findByText("October 2026", { selector: "h2" });
    const back = screen.getByRole("link", { name: "Back to November 2026" });
    expect(back.getAttribute("href")).toBe("/admin/company/payroll?tab=runs");
    expect(screen.queryByRole("button", { name: "Calculate Salary" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Calculate Again" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Lock This Month" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Change Government Deduction Amount" })).toBeNull();
    // The reminder and loose ends are about the salary month, not this one.
    expect(screen.queryByText(/Run salary for November 2026/)).toBeNull();
    expect(screen.queryByText("Before you run")).toBeNull();
  });

  it("shows the divisor-changed notice when the run and the setting differ", async () => {
    payroll.runs.history = [G_ROW];
    payroll.monthStatus = {
      ...payroll.monthStatus,
      divisorConvention: "fixed-30",
      lastRunDivisor: "fixed-26",
    };
    renderPayrollAt("/admin/company/payroll?tab=runs");
    await screen.findByText(/Divisor changed since this month was run/);
  });

  it("hides the divisor-changed notice when the run used the current setting", async () => {
    payroll.runs.history = [G_ROW];
    payroll.monthStatus = {
      ...payroll.monthStatus,
      divisorConvention: "fixed-30",
      lastRunDivisor: "fixed-30",
    };
    renderPayrollAt("/admin/company/payroll?tab=runs");
    await screen.findByText("Salary Calculation Summary");
    expect(screen.queryByText(/Divisor changed since this month was run/)).toBeNull();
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
    await screen.findAllByText("In Progress");
    expect(screen.queryByText(/Divisor changed since this month was run/)).toBeNull();
  });

  it("posts one lock on a double click", async () => {
    // The confirm button disables while the action runs; the first lock is
    // held here so the second click meets a disabled button.
    const held = new Promise<Response>(() => {});
    payroll.runs.history = [G_ROW];
    renderPayrollAt("/admin/company/payroll?tab=runs");
    await screen.findByRole("button", { name: "Lock This Month" });
    setRespond((url) => {
      if (url.includes("/payroll/months/2026-11/lock")) return held;
      return payrollStandard(url);
    });

    fireEvent.click(screen.getByRole("button", { name: "Lock This Month" }));
    const dialog = screen.getByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Lock Permanently" }));

    const locking = await within(dialog).findByRole("button", { name: "Locking…" });
    await waitFor(() => expect(locking).toBeDisabled());
    fireEvent.click(locking);

    const posts = sentRequests().filter(
      (r) => r.url.includes("/payroll/months/2026-11/lock") && r.method === "POST",
    );
    expect(posts.length).toBe(1);
  });

  it("shows the overdue notice on the Salary Runs page for everyone", async () => {
    payroll.monthStatus = { ...payroll.monthStatus, reminderPhase: "overdue" };
    renderPayrollAt("/admin/company/payroll?tab=runs");
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(
      "November 2026 salary is overdue. Wages must be paid by the 7th of the month after.",
    );
  });

  // 28-15 changed this requirement: extra payments moved to their own tab,
  // so the Runs tab no longer lists them — it says when staged ones wait.
  it("says staged extra payments wait for the run, and lists none of them", async () => {
    payroll.runs.offCycleLines = [offCycleRow({})];
    payroll.monthStatus = { ...payroll.monthStatus, stagedExtras: { count: 2, notInLastRun: 0 } };
    renderPayrollAt("/admin/company/payroll?tab=runs");
    await screen.findByText(/2 extra payments staged for/);
    expect(screen.queryByText("Festival bonus")).toBeNull();
    const link = screen.getByRole("link", { name: "See extra payments" });
    expect(link.getAttribute("href")).toContain("tab=extras");
  });

  it("counts only the lines added after the run, and points at the tab", async () => {
    payroll.runs.history = [G_ROW];
    payroll.monthStatus = { ...payroll.monthStatus, stagedExtras: { count: 2, notInLastRun: 2 } };
    renderPayrollAt("/admin/company/payroll?tab=runs");
    await screen.findByText(/2 extra payments added after November 2026 was calculated/);
    expect(screen.getByText(/Run November 2026 again to include them/)).toBeTruthy();
  });

  it("names the lines the last run skipped instead of calling them added after", async () => {
    payroll.runs.history = [G_ROW];
    payroll.monthStatus = { ...payroll.monthStatus, stagedExtras: { count: 4, notInLastRun: 0 } };
    renderPayrollAt("/admin/company/payroll?tab=runs");
    await screen.findByText(
      /4 extra payments for November 2026 were skipped by the last salary run/,
    );
    expect(screen.queryByText(/added after/)).toBeNull();
  });

  it("says both when some were added after the run and others were skipped", async () => {
    payroll.runs.history = [G_ROW];
    payroll.monthStatus = { ...payroll.monthStatus, stagedExtras: { count: 5, notInLastRun: 1 } };
    renderPayrollAt("/admin/company/payroll?tab=runs");
    await screen.findByText(
      /5 extra payments for November 2026 are not in the last salary run: 1 added after it was calculated and 4 skipped/,
    );
  });

  it("says '1 extra payment… was skipped' for a single skipped line", async () => {
    payroll.runs.history = [G_ROW];
    payroll.monthStatus = { ...payroll.monthStatus, stagedExtras: { count: 1, notInLastRun: 0 } };
    renderPayrollAt("/admin/company/payroll?tab=runs");
    await screen.findByText(/1 extra payment for November 2026 was skipped by the last salary run/);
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
    await screen.findByText(/3 included in salary slips, 4 not included \(see below\)/);
    expect(screen.queryByText(/7 not included/)).toBeNull();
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
    await screen.findByText("Salary History");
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
    await screen.findByText("Salary History");
    // One row per month: one October link, the older run hidden behind a toggle.
    expect(screen.getAllByRole("link", { name: "October 2026" })).toHaveLength(1);
    expect(screen.queryByText("Earlier run")).toBeNull();
    const toggle = screen.getByRole("button", { name: "Show 1 earlier run for October 2026" });
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(toggle);
    expect(screen.getAllByText("Earlier run")).toHaveLength(1);
    expect(screen.getByRole("button", { name: "Hide earlier runs for October 2026" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Hide earlier runs for October 2026" }));
    expect(screen.queryByText("Earlier run")).toBeNull();
    // The month is locked, so the chip shows once, on the latest run only.
    expect(screen.getAllByText("Locked")).toHaveLength(1);
    // An unlocked month has no chip.
    expect(screen.getByRole("link", { name: "September 2026" })).toBeTruthy();
    // A month with a single run has no toggle.
    expect(screen.getAllByRole("button", { name: /earlier run/ })).toHaveLength(1);
  });

  it("shows an open month as an Open chip", async () => {
    payroll.runs.history = [G_ROW];
    payroll.monthStatus = { ...payroll.monthStatus, locked: false };
    renderPayrollAt("/admin/company/payroll?tab=runs");
    expect((await screen.findByText("Open")).getAttribute("data-locked")).toBe("false");
    expect(screen.queryByText("Locked")).toBeNull();
  });

  it("shows a locked month as a Locked chip", async () => {
    payroll.runs.history = [G_ROW];
    payroll.monthStatus = { ...payroll.monthStatus, locked: true };
    renderPayrollAt("/admin/company/payroll?tab=runs");
    expect((await screen.findByText("Locked")).getAttribute("data-locked")).toBe("true");
    expect(screen.queryByText("Open")).toBeNull();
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
    renderPayrollAt("/admin/company/payroll?tab=runs&month=2026-11");
    fireEvent.click(
      await screen.findByRole("button", { name: "Change Government Deduction Amount" }),
    );
    const dialog = screen.getByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Employee" }));
    fireEvent.click(screen.getByRole("option", { name: /Asha V/ }));
    fireEvent.change(within(dialog).getByLabelText("Amount Per Month"), {
      target: { value: "12000.50" },
    });
    // The acknowledgment gates the save.
    const save = (): HTMLButtonElement =>
      within(dialog).getByRole("button", { name: "Save Changes" }) as HTMLButtonElement;
    expect(save().disabled).toBe(true);
    fireEvent.click(within(dialog).getByLabelText(/company is responsible for this change/));
    expect(save().disabled).toBe(false);
    fireEvent.click(save());
    await screen.findByText(/the override amount cannot be zero/);
    expect(within(dialog).getByRole("alert")).toBeTruthy();
    await waitFor(() => {
      const sent = lastSent("/run-override", "PUT");
      expect(sent.body).toEqual({
        month: "2026-11",
        field: "pf_employee",
        amount: "12000.50",
        acknowledgedLiability: true,
      });
    });
  });

  it("saves the override and shows the saved note", async () => {
    renderPayrollAt("/admin/company/payroll?tab=runs&month=2026-11");
    fireEvent.click(
      await screen.findByRole("button", { name: "Change Government Deduction Amount" }),
    );
    const dialog = screen.getByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Employee" }));
    fireEvent.click(screen.getByRole("option", { name: /Asha V/ }));
    fireEvent.change(within(dialog).getByLabelText("Amount Per Month"), {
      target: { value: "12000.50" },
    });
    fireEvent.click(within(dialog).getByLabelText(/company is responsible for this change/));
    fireEvent.click(within(dialog).getByRole("button", { name: "Save Changes" }));
    await screen.findByText("Amount Updated");
    const sent = lastSent("/run-override", "PUT");
    expect(sent.body).toEqual({
      month: "2026-11",
      field: "pf_employee",
      amount: "12000.50",
      acknowledgedLiability: true,
    });
  });

  it("offers the ESI employee share and sends esi_employee", async () => {
    renderPayrollAt("/admin/company/payroll?tab=runs&month=2026-11");
    fireEvent.click(
      await screen.findByRole("button", { name: "Change Government Deduction Amount" }),
    );
    const dialog = screen.getByRole("dialog");
    expect(
      within(dialog).getByRole("option", { name: "ESI – Employee's Share" }),
    ).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Employee" }));
    fireEvent.click(screen.getByRole("option", { name: /Asha V/ }));
    fireEvent.change(within(dialog).getByLabelText("Which Amount Do You Want to Change?"), {
      target: { value: "esi_employee" },
    });
    expect(
      (within(dialog).getByLabelText("Which Amount Do You Want to Change?") as HTMLSelectElement)
        .value,
    ).toBe("esi_employee");
    fireEvent.change(within(dialog).getByLabelText("Amount Per Month"), {
      target: { value: "150.00" },
    });
    fireEvent.click(within(dialog).getByLabelText(/company is responsible for this change/));
    fireEvent.click(within(dialog).getByRole("button", { name: "Save Changes" }));
    await screen.findByText("Amount Updated");
    expect(lastSent("/run-override", "PUT").body).toEqual({
      month: "2026-11",
      field: "esi_employee",
      amount: "150.00",
      acknowledgedLiability: true,
    });
  });
});
