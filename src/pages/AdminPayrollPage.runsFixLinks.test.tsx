import { describe, expect, it } from "bun:test";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { jsonResponse, sentRequests, setRespond } from "../testing/fetchMock";
import { row, team } from "../testing/employeesPageKit";
import {
  employmentRow,
  payroll,
  payrollStandard,
  renderPayrollAt,
  runRow,
  setUpPayrollPageTests,
} from "../testing/payrollPageKit";
import type { LockView, RunSkipReason } from "../features/admin/payrollRunApi";

setUpPayrollPageTests();

const FIX_DETAIL =
  "no joining date on the employment record — set it in the employee profile and run again";

function seedSkips(
  skips: Array<{
    employee?: string;
    reason: RunSkipReason;
    detail?: string;
    userId?: string;
  }>,
  options: { month?: string } = {},
): void {
  const month = options.month ?? "2026-11";
  // Every skipped member has an employment record on the BE; for the
  // joining-date ones it exists with the date unset.
  for (const skip of skips) {
    if (skip.userId !== undefined && payroll.employment[skip.userId] === undefined) {
      payroll.employment[skip.userId] = employmentRow(skip.userId, { joinDate: null });
    }
  }
  payroll.runs.history = [
    runRow({
      month,
      summary: {
        month,
        employees: 5,
        payslips: 4,
        skips: skips.map((skip) => ({
          employee: skip.employee ?? "Chitra D",
          reason: skip.reason,
          detail: skip.detail ?? FIX_DETAIL,
          userId: skip.userId,
        })),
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

function asNonOwner(): void {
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
}

const LOCK: LockView = {
  month: "2026-11",
  lockedAt: "2026-12-05T18:18:14.698Z",
  lockedBy: "u-owner",
  confirmation: {
    statement: "You cannot make any changes to salary, deductions or attendance for this month.",
    permanence:
      "Once the month is locked, it cannot be opened again. You cannot run the salary again or change any payslip.",
    remedy:
      "If anything is missed, you can add it to the next month's salary. It will be paid along with the next month's salary.",
    stagedOffCycleLines: [],
  },
};

/** The lazy route plus the mock's round trips can take longer than the
 *  default 1s under a loaded suite (the same rule as the override suite). */
const SLOW = { timeout: 4000 };

/** The month page's skipped-employees strip. */
async function findStrip(): Promise<HTMLElement> {
  const title = await screen.findByText("Employees left out", {}, SLOW);
  return title.closest("section") as HTMLElement;
}

/** Opens the fix queue from the month page's strip. */
async function openReview(): Promise<HTMLElement> {
  const strip = await findStrip();
  fireEvent.click(within(strip).getByRole("button", { name: /Review/ }));
  return screen.getByRole("dialog");
}

describe("Payroll: the skipped employees strip and fix queue", () => {
  it("summarises why people were left out and opens them in one dialog", async () => {
    addChitra();
    seedSkips([
      { employee: "Chitra D", reason: "missing_join_date", userId: "u-chitra" },
      { employee: "Bunty R", reason: "missing_join_date", userId: "u-bunty" },
      {
        employee: "Meera J",
        reason: "not_configured",
        detail: "no salary structure is effective for this month",
        userId: "u-meera",
      },
    ]);
    renderPayrollAt("/admin/company/payroll?tab=runs");

    // The strip stays a strip: the reasons and their counts, no cards.
    const strip = await findStrip();
    expect(within(strip).getByText("No joining date")).toBeInTheDocument();
    expect(within(strip).getByText("No salary structure")).toBeInTheDocument();
    expect(within(strip).getAllByText("2").length).toBeGreaterThan(0);

    const dialog = await openReview();
    expect(within(dialog).getByText("Chitra D")).toBeInTheDocument();
    expect(within(dialog).getByText("Bunty R")).toBeInTheDocument();
    expect(within(dialog).getByText("Meera J")).toBeInTheDocument();
  });

  it("saves a joining date in place and asks for a fresh calculation, not a silent fix", async () => {
    addChitra();
    seedSkips([{ employee: "Chitra D", reason: "missing_join_date", userId: "u-chitra" }]);
    payroll.refusals = {
      "PATCH /api/v1/members/u-chitra/employment": {
        status: 200,
        body: { ...employmentRow("u-chitra", { joinDate: "2026-01-05" }) },
      },
    };
    renderPayrollAt("/admin/company/payroll?tab=runs");

    const dialog = await openReview();
    const field = await within(dialog).findByLabelText("Joining date for Chitra D");
    fireEvent.change(field, { target: { value: "2026-01-05" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));

    await waitFor(() => {
      const patch = sentRequests().filter(
        (request) =>
          request.method === "PATCH" && request.url.includes("/members/u-chitra/employment"),
      );
      expect(patch).toHaveLength(1);
      // Only the field being fixed goes over the wire.
      expect(patch[0].body).toEqual({ joinDate: "2026-01-05" });
    });
    expect(await within(dialog).findByText(/Joining date set to/)).toBeInTheDocument();
    expect(within(dialog).getByText(/Calculate again to include them/)).toBeInTheDocument();
  });

  it("reads the live record when it opens, so a date set elsewhere shows as set", async () => {
    addChitra();
    seedSkips([{ employee: "Chitra D", reason: "missing_join_date", userId: "u-chitra" }]);
    // The run says "missing", but the record already carries the date — the
    // dialog must show the record's truth, not offer the edit again.
    payroll.employment["u-chitra"] = employmentRow("u-chitra", { joinDate: "2026-01-05" });
    renderPayrollAt("/admin/company/payroll?tab=runs");

    const dialog = await openReview();
    expect(await within(dialog).findByText(/Joining date set to/)).toBeInTheDocument();
    expect(within(dialog).queryByLabelText(/Joining date for/)).toBeNull();
    expect(within(dialog).getByText(/Calculate again to include them/)).toBeInTheDocument();
  });

  it("shows the owner-only note instead of a date field for a non-owner", async () => {
    asNonOwner();
    addChitra();
    seedSkips([{ employee: "Chitra D", reason: "missing_join_date", userId: "u-chitra" }]);
    renderPayrollAt("/admin/company/payroll?tab=runs");

    const dialog = await openReview();
    expect(within(dialog).queryByLabelText(/Joining date for/)).toBeNull();
    expect(within(dialog).getByText("Only the owner can change this")).toBeInTheDocument();
  });

  it("does not invent a record when the run stored no employee id", async () => {
    addChitra();
    seedSkips([{ employee: "Chitra D", reason: "missing_join_date" }]);
    renderPayrollAt("/admin/company/payroll?tab=runs");

    const dialog = await openReview();
    expect(within(dialog).queryByLabelText(/Joining date for/)).toBeNull();
    expect(within(dialog).getByText("No employee record to open")).toBeInTheDocument();
  });

  it("opens the employee's own profile from their name", async () => {
    addChitra();
    seedSkips([{ employee: "Chitra D", reason: "missing_join_date", userId: "u-chitra" }]);
    renderPayrollAt("/admin/company/payroll?tab=runs");

    const dialog = await openReview();
    const name = within(dialog).getByRole("link", { name: "Chitra D" });
    expect(name).toHaveAttribute("href", "/admin/company/employees/u-chitra");
  });

  it("links a missing salary structure to that employee's structure editor", async () => {
    addChitra();
    seedSkips([
      {
        employee: "Chitra D",
        reason: "not_configured",
        detail: "no salary structure is effective for this month",
        userId: "u-chitra",
      },
    ]);
    renderPayrollAt("/admin/company/payroll?tab=runs");

    const dialog = await openReview();
    const link = within(dialog).getByRole("link", { name: "Assign salary structure for Chitra D" });
    expect(link).toHaveAttribute("href", "/admin/company/payroll?tab=structures&employee=u-chitra");
  });

  it("does not open the editor for an employee the roster no longer holds", async () => {
    addChitra();
    // The run stored an id this team no longer has: a structure link would
    // open the editor with nobody selected, so the row explains instead.
    seedSkips([
      {
        employee: "Gone Person",
        reason: "not_configured",
        detail: "no salary structure is effective for this month",
        userId: "u-gone",
      },
    ]);
    renderPayrollAt("/admin/company/payroll?tab=runs");

    const dialog = await openReview();
    expect(within(dialog).getByText("No employee record to open")).toBeInTheDocument();
    expect(within(dialog).queryByRole("link", { name: /Assign salary structure/ })).toBeNull();
  });

  it("does not link attendance enrolment, which the console cannot edit yet", async () => {
    addChitra();
    seedSkips([
      {
        employee: "Chitra D",
        reason: "never_enrolled",
        detail: "no attendance enrolment covers this month — enroll the employee to run payroll",
        userId: "u-chitra",
      },
    ]);
    renderPayrollAt("/admin/company/payroll?tab=runs");

    const dialog = await openReview();
    expect(within(dialog).getByText("Attendance not enrolled")).toBeInTheDocument();
    expect(within(dialog).queryByRole("link", { name: /for Chitra D/ })).toBeNull();
    // No dead link: the row names who does the enrolment and what follows it.
    expect(
      within(dialog).getByText(
        "Attendance enrolment is set up by the Fenzit team, not in this console. Ask them to enrol this employee, then calculate again — the new calculation includes them.",
      ),
    ).toBeInTheDocument();
    // The only link on the row is the name, which opens the profile.
    const links = within(dialog)
      .getAllByRole("link")
      .map((link) => link.getAttribute("href"));
    expect(links).toEqual(["/admin/company/employees/u-chitra"]);
  });

  it("says the month cannot be calculated again when attendance is fixed late", async () => {
    addChitra();
    seedSkips([{ employee: "Chitra D", reason: "never_enrolled", userId: "u-chitra" }]);
    payroll.monthStatus = { ...payroll.monthStatus, locked: true };
    payroll.runs.lock = LOCK;
    renderPayrollAt("/admin/company/payroll?tab=runs");

    const dialog = await openReview();
    // A locked month can never be recalculated, so the row must not promise it.
    expect(
      within(dialog).getByText(
        "Attendance enrolment is set up by the Fenzit team, not in this console. Ask them to enrol this employee; this month cannot be calculated again.",
      ),
    ).toBeInTheDocument();
    expect(within(dialog).queryByText(/then calculate again/)).toBeNull();
  });

  it("leaves a no-salary-due skip without a record link", async () => {
    addChitra();
    seedSkips([
      { employee: "Chitra D", reason: "empty_window", detail: "no salary is due for this month" },
    ]);
    renderPayrollAt("/admin/company/payroll?tab=runs");

    const dialog = await openReview();
    expect(
      within(dialog).queryByRole("link", { name: /Set joining date|Assign salary structure/ }),
    ).toBeNull();
    expect(within(dialog).getByText("Chitra D")).toBeInTheDocument();
    // Nothing owed is a finished row, not an open task.
    expect(
      within(dialog).getByText(
        "That means no payslip is created and nothing needs fixing — the month falls outside this employee's employment dates.",
      ),
    ).toBeInTheDocument();
  });

  it("reads a month of no-salary-due skips as settled, not as a fix queue", async () => {
    addChitra();
    seedSkips([
      { employee: "Chitra D", reason: "empty_window", detail: "no salary is due for this month" },
    ]);
    renderPayrollAt("/admin/company/payroll?tab=runs");

    // No warning accent: there is nothing here for the owner to chase.
    const strip = await findStrip();
    expect(strip).toHaveAttribute("data-tone", "info");
    expect(
      within(strip).getByText("Nothing to fix — no pay is owed for this month."),
    ).toBeInTheDocument();

    const dialog = await openReview();
    expect(
      within(dialog).getByText(/employee got no payslip this month because no salary was due/),
    ).toBeInTheDocument();
    expect(within(dialog).getByText(/Nothing here needs fixing/)).toBeInTheDocument();
    expect(within(dialog).queryByText(/Fix a record and calculate again/)).toBeNull();
  });

  it("keeps the warning and the fix hint when a real fix sits beside a no-salary-due row", async () => {
    addChitra();
    seedSkips([
      { employee: "Chitra D", reason: "missing_join_date", userId: "u-chitra" },
      { employee: "Chitra D", reason: "empty_window", detail: "no salary is due for this month" },
    ]);
    renderPayrollAt("/admin/company/payroll?tab=runs");

    const strip = await findStrip();
    expect(strip).toHaveAttribute("data-tone", "warning");
    expect(within(strip).queryByText(/Nothing to fix/)).toBeNull();

    const dialog = await openReview();
    expect(within(dialog).getByText(/Fix a record and calculate again/)).toBeInTheDocument();
    expect(within(dialog).queryByText(/Nothing here needs fixing/)).toBeNull();
  });

  it("offers no editor on a locked month", async () => {
    addChitra();
    seedSkips([{ employee: "Chitra D", reason: "missing_join_date", userId: "u-chitra" }]);
    payroll.monthStatus = { ...payroll.monthStatus, locked: true };
    payroll.runs.lock = LOCK;
    renderPayrollAt("/admin/company/payroll?tab=runs");

    const dialog = await openReview();
    expect(within(dialog).queryByLabelText(/Joining date for/)).toBeNull();
    expect(within(dialog).getByText(FIX_DETAIL)).toBeInTheDocument();
  });

  it("offers no editor on a read-only past month", async () => {
    addChitra();
    seedSkips([{ employee: "Chitra D", reason: "missing_join_date", userId: "u-chitra" }], {
      month: "2026-10",
    });
    renderPayrollAt("/admin/company/payroll?tab=runs&month=2026-10");

    const dialog = await openReview();
    expect(within(dialog).queryByLabelText(/Joining date for/)).toBeNull();
  });

  it("matches the id's member even when another member shares the name", async () => {
    team.rows = [
      ...team.rows,
      row("u-chitra-1", "Chitra D", "employee", "active"),
      row("u-chitra-2", "Chitra D", "employee", "active"),
    ];
    seedSkips([{ employee: "Chitra D", reason: "missing_join_date", userId: "u-chitra-2" }]);
    renderPayrollAt("/admin/company/payroll?tab=runs");

    const dialog = await openReview();
    const field = await within(dialog).findByLabelText("Joining date for Chitra D");
    expect(field).toBeInTheDocument();
    // The code on the row belongs to the id, not to the namesake.
    expect(within(dialog).getByLabelText("Employee code E-u-chitra-2")).toBeInTheDocument();
  });
});
