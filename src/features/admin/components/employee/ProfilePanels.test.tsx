import { describe, expect, it } from "bun:test";
import { render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import type { ReactElement } from "react";
import type { JobRow, JobsPageResult, LeaveRow, Page } from "../../companyApi";
import type { PayslipBreakup } from "../../payslipBreakup";
import { ProfileJobsPanel } from "./ProfileJobsPanel";
import { ProfileLeavePanel } from "./ProfileLeavePanel";
import { ProfileAttendancePanel } from "./ProfileAttendancePanel";
import { ProfilePayrollPanel } from "./ProfilePayrollPanel";
import { PayslipBreakupCard } from "./PayslipBreakupCard";
import type { SalaryStructureView } from "../../payrollViews";

const leaveRow = (overrides: Partial<LeaveRow> = {}): LeaveRow => ({
  id: "r-1",
  employeeId: "u-a",
  employeeName: "Asha V",
  employeeCode: "E-u-a",
  leaveTypeId: "t-earned",
  leaveTypeCode: "earned",
  leaveTypeName: "Earned Leave",
  startDate: "2026-11-17",
  endDate: "2026-11-18",
  part: "first_half",
  reason: "Family",
  createdAt: "2026-11-10T12:00:00Z",
  status: "approved",
  workingDays: 2,
  totalDays: 2,
  dates: [{ date: "2026-11-17", state: "approved" }],
  ...overrides,
});

function renderElement(element: ReactElement, action?: () => Promise<unknown>) {
  const router = createMemoryRouter([{ path: "*", element, action }], {
    initialEntries: ["/admin/company/employees/u-a"],
  });
  render(<RouterProvider router={router} />);
}

describe("ProfileJobsPanel: failed and paged job history", () => {
  const emptyJobs: JobsPageResult = {
    data: [],
    total: 0,
    page: 1,
    pageSize: 50,
    pages: 1,
    stats: {
      total: 0,
      scheduled: 0,
      inProgress: 0,
      pendingApproval: 0,
      completed: 0,
      cancelled: 0,
      rejected: 0,
      completed30d: 0,
    },
  };

  it("renders the load-failed card when the jobs read failed", () => {
    renderElement(<ProfileJobsPanel jobs={{ ok: false }} canAssignJob={false} />);
    expect(screen.getByText("We could not load the employee's job history.")).toBeTruthy();
  });

  it("shows the paged-note with a link when more jobs exist than shown", () => {
    const job: JobRow = {
      id: "j-1",
      jobNumber: "JOB-1",
      status: "completed",
      priority: null,
      scheduledStart: null,
      currentStep: null,
      skill: null,
      technician: null,
      customer: null,
      description: null,
      serviceLocation: "MG Road",
      completedAt: null,
      createdAt: "2026-01-01T00:00:00Z",
      decidedAt: null,
      rejectionReason: null,
      currentStepIndex: null,
      workflowTemplate: null,
    };
    const jobs: JobsPageResult = {
      data: [job],
      total: 5,
      page: 1,
      pageSize: 1,
      pages: 5,
      stats: {
        total: 5,
        scheduled: 0,
        inProgress: 0,
        pendingApproval: 0,
        completed: 5,
        cancelled: 0,
        rejected: 0,
        completed30d: 0,
      },
    };
    renderElement(<ProfileJobsPanel jobs={{ ok: true, data: jobs }} canAssignJob />);
    expect(screen.getByText(/Showing the latest 1 jobs out of 5/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Open the Jobs page" })).toBeTruthy();
  });

  it("points at the Assign Job button when the profile can assign jobs", () => {
    renderElement(<ProfileJobsPanel jobs={{ ok: true, data: emptyJobs }} canAssignJob />);
    expect(
      screen.getByText(
        "No jobs assigned yet. Use the Assign Job button above to assign the first job.",
      ),
    ).toBeTruthy();
  });

  it("omits the Assign Job instruction when the profile cannot assign jobs", () => {
    renderElement(<ProfileJobsPanel jobs={{ ok: true, data: emptyJobs }} canAssignJob={false} />);
    expect(screen.getByText("No jobs assigned yet.")).toBeTruthy();
    expect(screen.queryByText(/Assign Job button/)).toBeNull();
  });
});

describe("ProfileLeavePanel: failed/empty balances and request parts", () => {
  it("shows the failed balance and failed requests cards", () => {
    renderElement(<ProfileLeavePanel balances={{ ok: false }} requests={{ ok: false }} />);
    expect(screen.getByText("We could not load the employee's leave balance.")).toBeTruthy();
    expect(screen.getByText("We could not load the employee's leave requests.")).toBeTruthy();
  });

  it("shows the empty setup line when no leave types exist", () => {
    renderElement(
      <ProfileLeavePanel
        balances={{ ok: true, data: [] }}
        requests={{ ok: true, data: { data: [], nextCursor: null, hasMore: false } }}
      />,
    );
    expect(screen.getByText("No leave types have been set up for your company yet.")).toBeTruthy();
  });

  it("humanises an underscored half-day part in the requests table", () => {
    const page: Page<LeaveRow> = { data: [leaveRow()], nextCursor: null, hasMore: true };
    renderElement(
      <ProfileLeavePanel
        balances={{
          ok: true,
          data: [
            {
              typeId: "t-earned",
              code: "earned",
              name: "Earned Leave",
              accrualMode: "monthly",
              accrualDays: 1,
              enabled: true,
              remaining: 1,
            },
          ],
        }}
        requests={{ ok: true, data: page }}
      />,
    );
    expect(screen.getByText("First Half")).toBeTruthy();
    expect(screen.getByText(/Showing only the latest 1 leave request/)).toBeTruthy();
  });
});

describe("ProfileAttendancePanel: missing assignment date and failed punches", () => {
  const enrolment = {
    employeeId: "u-a",
    memberStatus: "active" as const,
    attendanceEnabled: true,
    attendanceAccess: "active" as const,
    attendanceStartDate: null,
    officeId: "o-1",
    officeName: "MG Road",
  };

  it("says the assignment date is unavailable and skips office details when the office read failed", () => {
    renderElement(
      <ProfileAttendancePanel
        memberName="Asha V"
        basePath="/admin/company/employees/u-a"
        month="2026-11"
        enrolment={{ ok: true, data: enrolment }}
        office={{ ok: false }}
        punches={{ ok: true, data: [] }}
      />,
    );
    expect(screen.getByText("Assignment date not available.")).toBeTruthy();
    expect(screen.getByText("We could not load the work timings.")).toBeTruthy();
  });

  it("renders the failed attendance history card", () => {
    renderElement(
      <ProfileAttendancePanel
        memberName="Asha V"
        basePath="/admin/company/employees/u-a"
        month="2026-11"
        enrolment={{ ok: true, data: null }}
        office={{ ok: true, data: null }}
        punches={{ ok: false }}
      />,
    );
    expect(screen.getByText("We could not load the attendance history.")).toBeTruthy();
  });

  it("does not promise future check-ins when the enrolment read failed and punches are empty", () => {
    renderElement(
      <ProfileAttendancePanel
        memberName="Asha V"
        basePath="/admin/company/employees/u-a"
        month="2026-11"
        enrolment={{ ok: false }}
        office={{ ok: true, data: null }}
        punches={{ ok: true, data: [] }}
      />,
    );
    expect(screen.getByText("We could not load the attendance history.")).toBeTruthy();
    expect(screen.queryByText(/once Asha V checks in/)).toBeNull();
  });

  it("explains ended access for a history-only employee with no punches this month", () => {
    renderElement(
      <ProfileAttendancePanel
        memberName="Asha V"
        basePath="/admin/company/employees/u-a"
        month="2026-11"
        enrolment={{
          ok: true,
          data: {
            ...enrolment,
            attendanceAccess: "history_only",
            attendanceStartDate: null,
            attendanceEndedOn: "2026-08-31",
          },
        }}
        office={{ ok: true, data: null }}
        punches={{ ok: true, data: [] }}
      />,
    );
    expect(screen.getByText("Attendance access ended on 31 Aug 2026.")).toBeTruthy();
    expect(
      screen.getByText(
        "No work timings are shown because this employee's attendance access has ended.",
      ),
    ).toBeTruthy();
    expect(
      screen.getByText(
        "Attendance access for Asha V ended on 31 Aug 2026, so there is no attendance history for this month.",
      ),
    ).toBeTruthy();
    expect(screen.queryByText(/once Asha V checks in/)).toBeNull();
  });
});

describe("PayslipBreakupCard: failed and mismatched LOP days", () => {
  it("shows the generic title and failed line when the breakup read failed", () => {
    renderElement(<PayslipBreakupCard breakup={{ ok: false }} />);
    expect(screen.getByText("How the days were counted")).toBeTruthy();
    expect(screen.getByText("The day-by-day breakup could not load.")).toBeTruthy();
  });

  it("explains a difference between the table's and payslip's LOP days", () => {
    const breakup: PayslipBreakup = {
      month: "2026-11",
      slipLopDays: 1,
      tableLopDays: 2,
      rows: [
        {
          date: "2026-11-03",
          what: "Absent, no check-in",
          counts: "Loss of pay (1 day deducted)",
          lop: true,
        },
        {
          date: "2026-11-04",
          what: "Absent, no check-in",
          counts: "Loss of pay (1 day deducted)",
          lop: true,
        },
      ],
    };
    renderElement(<PayslipBreakupCard breakup={{ ok: true, data: breakup }} />);
    expect(screen.getByText(/table reads today's attendance and shows 2 loss-of-pay/)).toBeTruthy();
  });
});

describe("ProfilePayrollPanel: failed slices and a non-month payslip label", () => {
  const base = {
    memberUserId: "u-a",
    memberName: "Asha V",
    basePath: "/admin/company/employees/u-a",
    extras: {
      ok: true as const,
      data: { month: "2026-11", salaryMonth: "2026-11", monthLocked: false, lines: [] },
    },
    breakup: { ok: true as const, data: null },
  };

  it("shows the failed structure and payslip lines", () => {
    renderElement(
      <ProfilePayrollPanel {...base} structures={{ ok: false }} payslips={{ ok: false }} />,
    );
    expect(screen.getByText("The salary structure could not load.")).toBeTruthy();
    expect(screen.getByText("The payslips could not load.")).toBeTruthy();
  });

  it("prints a non-YYYY-MM payslip month as the server sent it", () => {
    const structures: SalaryStructureView[] = [];
    renderElement(
      <ProfilePayrollPanel
        {...base}
        structures={{ ok: true, data: structures }}
        payslips={{
          ok: true,
          data: [
            {
              id: "p-1",
              membershipId: "m-a",
              slipNumber: "S-1",
              month: "2026-Q1",
              payableDays: 30,
              lopDays: 0,
              paidDays: 30,
              grossEarnings: 30000,
              netWages: 28000,
              dateOfJoining: null,
              wagePeriodStart: null,
              wagePeriodEnd: null,
            },
          ],
        }}
      />,
    );
    expect(screen.getByText("2026-Q1")).toBeTruthy();
  });
});
