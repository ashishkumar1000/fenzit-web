import { describe, expect, it } from "bun:test";
import { screen, within } from "@testing-library/react";
import { row, team } from "../testing/employeesPageKit";
import { payroll, renderPayrollAt, runRow, setUpPayrollPageTests } from "../testing/payrollPageKit";
import type { LockView, RunSkipReason } from "../features/admin/payrollRunApi";

setUpPayrollPageTests();

const FIX_DETAIL =
  "no joining date on the employment record — set it in the employee profile and run again";

function seedSkip(
  reason: RunSkipReason,
  options: { employee?: string; detail?: string; userId?: string; month?: string } = {},
): void {
  const month = options.month ?? "2026-11";
  payroll.runs.history = [
    runRow({
      month,
      summary: {
        month,
        employees: 5,
        payslips: 4,
        skips: [
          {
            employee: options.employee ?? "Chitra D",
            reason,
            detail: options.detail ?? FIX_DETAIL,
            userId: options.userId,
          },
        ],
        warnings: [],
        offCycle: { staged: 0, applied: 0, orphaned: [] },
        recovery: {
          outstandingBefore: "0.00",
          outstandingAfter: "0.00",
          raisedThisRun: "0.00",
        },
      },
    }),
  ];
}

function addChitra(name = "Chitra D"): void {
  team.rows = [...team.rows, row("u-chitra", name, "employee", "active")];
}

const LOCK: LockView = {
  month: "2026-11",
  lockedAt: "2026-12-05T18:18:14.698Z",
  lockedBy: "u-owner",
  confirmation: {
    statement: "November 2026's payroll is now final.",
    permanence: "A lock cannot be undone.",
    remedy: "Corrections ride the next month's off-cycle lines.",
    stagedOffCycleLines: [],
  },
};

describe("Payroll: skipped-employee fix links", () => {
  it("takes a missing joining date to that employee's profile", async () => {
    addChitra();
    seedSkip("missing_join_date", { userId: "u-chitra" });
    renderPayrollAt("/admin/company/payroll?tab=runs");

    await screen.findByText("Employees Not Included");
    const link = screen.getByRole("link", { name: "Add joining date for Chitra D" });
    expect(link).toHaveAttribute("href", "/admin/company/employees/u-chitra");
    // The employee's code and the BE's sentence are still on the row.
    const item = link.closest("li") as HTMLElement;
    expect(within(item).getByText("E-u-chitra")).toBeInTheDocument();
    expect(within(item).getByText(FIX_DETAIL)).toBeInTheDocument();
  });

  it("uses the stable user id when the display name has moved on", async () => {
    addChitra("Chitra Dutta");
    seedSkip("missing_join_date", { employee: "Chitra D", userId: "u-chitra" });
    renderPayrollAt("/admin/company/payroll?tab=runs");

    await screen.findByText("Employees Not Included");
    expect(screen.getByRole("link", { name: "Add joining date for Chitra D" })).toHaveAttribute(
      "href",
      "/admin/company/employees/u-chitra",
    );
  });

  it("does not fall back to a name when the run has no stable id", async () => {
    // Runs stored before the id was added, and any namesake edge, get no
    // link rather than a guess at the wrong profile.
    addChitra();
    seedSkip("missing_join_date", { employee: "Chitra D" });
    renderPayrollAt("/admin/company/payroll?tab=runs");

    await screen.findByText("Employees Not Included");
    expect(screen.queryByRole("link", { name: /Add joining date/ })).toBeNull();
    expect(screen.getByText("Chitra D")).toBeInTheDocument();
  });

  it("links a missing salary structure to that employee's structure editor", async () => {
    addChitra();
    seedSkip("not_configured", {
      employee: "Chitra D",
      detail: "no salary structure is effective for this month",
      userId: "u-chitra",
    });
    renderPayrollAt("/admin/company/payroll?tab=runs");

    await screen.findByText("Employees Not Included");
    expect(
      screen.getByRole("link", { name: "Open salary structure for Chitra D" }),
    ).toHaveAttribute("href", "/admin/company/payroll?tab=structures&employee=u-chitra");
  });

  it("does not link attendance enrolment, which the console cannot edit yet", async () => {
    addChitra();
    seedSkip("never_enrolled", {
      employee: "Chitra D",
      detail: "no attendance enrolment covers this month — enroll the employee to run payroll",
      userId: "u-chitra",
    });
    renderPayrollAt("/admin/company/payroll?tab=runs");

    await screen.findByText("Employees Not Included");
    expect(screen.getByText("Attendance Not Enrolled")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /for Chitra D/ })).toBeNull();
  });

  it("links the id's member even when another member shares the name", async () => {
    team.rows = [
      ...team.rows,
      row("u-chitra-1", "Chitra D", "employee", "active"),
      row("u-chitra-2", "Chitra D", "employee", "active"),
    ];
    seedSkip("missing_join_date", { userId: "u-chitra-2" });
    renderPayrollAt("/admin/company/payroll?tab=runs");

    await screen.findByText("Employees Not Included");
    expect(screen.getByRole("link", { name: "Add joining date for Chitra D" })).toHaveAttribute(
      "href",
      "/admin/company/employees/u-chitra-2",
    );
  });

  it("does not use a same-named member when the stored id belongs to someone else", async () => {
    addChitra();
    seedSkip("missing_join_date", { userId: "u-other" });
    renderPayrollAt("/admin/company/payroll?tab=runs");

    await screen.findByText("Employees Not Included");
    expect(screen.queryByRole("link", { name: /Add joining date/ })).toBeNull();
    // The row itself still renders, so the owner sees who was skipped.
    expect(screen.getByText("Chitra D")).toBeInTheDocument();
  });

  it("leaves a no-salary-due skip without a record link", async () => {
    addChitra();
    seedSkip("empty_window", {
      detail: "no salary is due for this month",
      userId: "u-chitra",
    });
    renderPayrollAt("/admin/company/payroll?tab=runs");

    await screen.findByText("Employees Not Included");
    expect(
      screen.queryByRole("link", {
        name: /Add joining date|Open salary structure|Open profile/,
      }),
    ).toBeNull();
  });

  it("offers no fix action on a locked month", async () => {
    addChitra();
    seedSkip("missing_join_date", { userId: "u-chitra" });
    payroll.monthStatus = { ...payroll.monthStatus, locked: true };
    payroll.runs.lock = LOCK;
    renderPayrollAt("/admin/company/payroll?tab=runs");

    await screen.findByText("Employees Not Included");
    expect(screen.queryByRole("link", { name: /Add joining date/ })).toBeNull();
    expect(screen.getByText(FIX_DETAIL)).toBeInTheDocument();
  });

  it("offers no fix action on a read-only past month", async () => {
    addChitra();
    seedSkip("missing_join_date", { userId: "u-chitra", month: "2026-10" });
    renderPayrollAt("/admin/company/payroll?tab=runs&month=2026-10");

    await screen.findByText("Employees Not Included");
    expect(screen.queryByRole("link", { name: /Add joining date/ })).toBeNull();
    expect(screen.getByText(FIX_DETAIL)).toBeInTheDocument();
  });

  it("renders one link per fixable skip in a run with several", async () => {
    team.rows = [
      ...team.rows,
      row("u-chitra", "Chitra D", "employee", "active"),
      row("u-bunty", "Bunty R", "employee", "active"),
    ];
    payroll.runs.history = [
      runRow({
        month: "2026-11",
        summary: {
          month: "2026-11",
          employees: 5,
          payslips: 3,
          skips: [
            {
              employee: "Chitra D",
              reason: "missing_join_date",
              detail: FIX_DETAIL,
              userId: "u-chitra",
            },
            {
              employee: "Bunty R",
              reason: "empty_window",
              detail: "no salary is due for this month",
              userId: "u-bunty",
            },
          ],
          warnings: [],
          offCycle: { staged: 0, applied: 0, orphaned: [] },
          recovery: {
            outstandingBefore: "0.00",
            outstandingAfter: "0.00",
            raisedThisRun: "0.00",
          },
        },
      }),
    ];
    renderPayrollAt("/admin/company/payroll?tab=runs");

    await screen.findByText("Employees Not Included");
    expect(screen.getByRole("link", { name: "Add joining date for Chitra D" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /for Bunty R/ })).toBeNull();
    expect(screen.getByText("Bunty R")).toBeInTheDocument();
  });
});
