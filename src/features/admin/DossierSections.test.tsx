import { afterEach, describe, expect, it } from "bun:test";
import { cleanup, render, screen, within } from "@testing-library/react";
import {
  AttendanceSection,
  CompaniesSection,
  CompanySummarySection,
  JobsSection,
  LeaveEventsSection,
  LeaveSection,
} from "./DossierSections";
import type { DossierCompany, DossierMembership, LookupResponse } from "./dossier-types";
// The staff dossier's dataset cards: each states its true total in the meta
// line, shows its rows with "—" fallbacks for absent optional fields, and
// adds the "And N more" footer only when the shown rows are a capped slice.
afterEach(cleanup);
function baseDossier(): LookupResponse {
  return {
    user: {
      id: "u-1",
      name: null,
      countryCode: "+91",
      phoneNumber: "9876543210",
      email: null,
      platformAdmin: false,
      disabled: false,
      createdAt: null,
      lastSignInAt: null,
      authCreatedAt: null,
    },
    counts: {
      jobs: 0,
      skills: 0,
      auditRows: 0,
      membershipsAll: 0,
      notifications: 0,
      attendanceRecords: 0,
      attendanceAttempts: 0,
      leaveRequests: 0,
      reports: 0,
      activityRows: 0,
      invitesSent: 0,
    },
    memberships: [],
    offices: [],
    jobs: [],
    attendance: {
      recent: [],
      attempts: [],
      records: 0,
      attemptsCount: 0,
      corrections: 0,
      overrides: 0,
      overridesAuthored: 0,
      weeklyOff: 0,
      enrolments: 0,
    },
    leave: [],
    leaveDays: [],
    leaveEvents: [],
    skills: [],
    invites: { sent: [], invitedBy: null },
    authored: { corrections: [] },
    notifications: [],
    audit: [],
    activity: [],
    reports: [],
    company: null,
  };
}
const COMPANY: DossierCompany = {
  name: "  Acme Electricals  ",
  members: 4,
  customers: 12,
  jobs: 30,
  attendanceRows: 90,
  address: "12 Park Street",
  state: "KA",
  timezone: "Asia/Kolkata",
  isFounder: true,
  gstin: "29ABCDE1234F1Z5",
  upi: "acme@upi",
  validityUntil: null,
};
describe("DossierSections: company summary", () => {
  it("shows the trimmed company name, counts, and optional identifiers with dash fallbacks", () => {
    const view = render(<CompanySummarySection company={COMPANY} />);
    expect(screen.getByRole("heading", { name: "Company" })).toBeInTheDocument();
    expect(screen.getByText("Acme Electricals")).toBeInTheDocument();
    const table = screen.getByRole("table");
    for (const value of ["4", "12", "30", "90", "29ABCDE1234F1Z5", "acme@upi", "KA"]) {
      expect(within(table).getByText(value)).toBeInTheDocument();
    }
    view.rerender(
      <CompanySummarySection
        company={{ ...COMPANY, name: "Acme", gstin: null, upi: null, state: null }}
      />,
    );
    expect(within(screen.getByRole("table")).getAllByText("—")).toHaveLength(3);
  });
});
describe("DossierSections: companies", () => {
  function membership(overrides: Partial<DossierMembership> = {}): DossierMembership {
    return {
      companyId: "co-1",
      company: "Acme",
      role: "company_admin",
      status: "active",
      employeeCode: null,
      invitedBy: null,
      joined: "2026-01-05T04:30:00Z",
      isFounder: false,
      validityUntil: null,
      ...overrides,
    };
  }
  it("shows the founder suffix, dash fallbacks and the empty state", () => {
    const view = render(
      <CompaniesSection
        memberships={[
          membership({ company: "Acme", isFounder: true }),
          membership({
            company: "Beta",
            role: "employee",
            status: "invited",
            employeeCode: "EMP-2",
            invitedBy: "Ravi",
          }),
        ]}
      />,
    );
    expect(screen.getByText("2")).toBeInTheDocument();
    expect(screen.getByText("Acme (Founder)")).toBeInTheDocument();
    expect(screen.getByText("Beta")).toBeInTheDocument();
    expect(screen.getByText("Company admin")).toBeInTheDocument();
    expect(screen.getByText("EMP-2")).toBeInTheDocument();
    expect(screen.getByText("Ravi")).toBeInTheDocument();
    expect(screen.getAllByText("—")).toHaveLength(2);
    view.rerender(<CompaniesSection memberships={[]} />);
    expect(screen.getByText("This person is not part of any company.")).toBeInTheDocument();
    expect(screen.queryByText("Acme (Founder)")).toBeNull();
  });
});
describe("DossierSections: jobs", () => {
  it("renders the capped slice with the true total and dash fallbacks", () => {
    render(
      <JobsSection
        total={5}
        jobs={[
          {
            jobNumber: "JOB-1",
            status: "in_progress",
            priority: null,
            scheduledStart: null,
            currentStep: null,
            completedAt: null,
            serviceLocation: null,
            photos: 2,
            customer: null,
            skill: null,
          },
        ]}
      />,
    );
    expect(screen.getByText("And 4 more jobs")).toBeInTheDocument();
    expect(screen.getByText("JOB-1")).toBeInTheDocument();
    expect(screen.getByText("In progress")).toBeInTheDocument();
    expect(screen.getByText("2")).toBeInTheDocument();
    expect(within(screen.getByRole("table")).getAllByText("—")).toHaveLength(4);
  });
  it("omits the footer when every job is shown", () => {
    render(<JobsSection total={0} jobs={[]} />);
    expect(screen.getByText("This person has not worked on any jobs.")).toBeInTheDocument();
    expect(screen.queryByText(/And \d+ more/)).toBeNull();
  });
});
describe("DossierSections: attendance", () => {
  const attendance: LookupResponse["attendance"] = {
    records: 8,
    attemptsCount: 3,
    corrections: 1,
    overrides: 2,
    overridesAuthored: 4,
    weeklyOff: 0,
    enrolments: 1,
    recent: [
      {
        workDate: "2026-11-20",
        checkin: null,
        checkout: "2026-11-20T06:10:00Z",
        checkinDistance: 140,
        checkoutDistance: 1500,
        mocked: true,
      },
      {
        workDate: "2026-11-19",
        checkin: "2026-11-19T02:05:00Z",
        checkout: null,
        checkinDistance: null,
        checkoutDistance: 90,
        mocked: false,
      },
    ],
    attempts: [
      {
        kind: "check_in",
        outcome: "succeeded",
        provider: null,
        distance: 20,
        mocked: false,
        createdAt: null,
      },
    ],
  };
  it("states the true total, the latest-five note, the chips and row states", () => {
    render(<AttendanceSection attendance={attendance} />);
    expect(
      screen.getByText("Showing 8 attendance records. Latest 5 are shown."),
    ).toBeInTheDocument();
    for (const chip of [
      "Check-in attempts 3",
      "Attendance corrections 1",
      "Attendance changes 2 (authored 4)",
      "Weekly holidays 0",
      "Attendance enrolments 1",
    ]) {
      expect(screen.getByText(chip)).toBeInTheDocument();
    }
    expect(screen.getByText("Test Location")).toBeInTheDocument();
    expect(screen.getByText("Verified")).toBeInTheDocument();
    expect(screen.getByText("1.5 km")).toBeInTheDocument();
    expect(screen.getByText("140 m")).toBeInTheDocument();
    expect(screen.getByText("Check in")).toBeInTheDocument();
    const tables = screen.getAllByRole("table");
    expect(tables).toHaveLength(2);
    expect(within(tables[1]).getAllByText("—")).toHaveLength(2);
  });
  it("shows no latest-five note at five records and no attempts table when there are none", () => {
    render(
      <AttendanceSection
        attendance={{ ...attendance, records: 5, recent: attendance.recent, attempts: [] }}
      />,
    );
    expect(screen.getByText("Showing 5 attendance records.")).toBeInTheDocument();
    expect(screen.queryByText(/Latest 5 are shown/)).toBeNull();
    expect(screen.getAllByRole("table")).toHaveLength(1);
  });
});
describe("DossierSections: leave and leave history", () => {
  it("renders leave rows, status fallbacks, leave-day chips and capped footer", () => {
    const d = baseDossier();
    d.counts.leaveRequests = 3;
    d.leave = [
      {
        start: "2026-11-20",
        end: "2026-11-21",
        part: "half_day",
        lastState: "approved",
        reason: null,
      },
      {
        start: "2026-11-25",
        end: "2026-11-25",
        part: "full_day",
        lastState: null,
        reason: "Family event",
      },
    ];
    d.leaveDays = [{ date: "2026-11-20", state: "half_day" }];
    render(<LeaveSection d={d} />);
    expect(screen.getByText("And 1 more requests")).toBeInTheDocument();
    expect(screen.getByText("Half day")).toBeInTheDocument();
    expect(screen.getByText("Approved")).toBeInTheDocument();
    expect(screen.getByText("Family event")).toBeInTheDocument();
    expect(screen.getByText("Leave Days by Status")).toBeInTheDocument();
    expect(screen.getByText("20 Nov 2026 · Half day")).toBeInTheDocument();
    expect(within(screen.getAllByRole("table")[0]).getAllByText("—")).toHaveLength(2);
  });
  it("shows the leave empty state and hides the day chips section when there are no days", () => {
    render(<LeaveSection d={baseDossier()} />);
    expect(screen.getByText("No leave requests found.")).toBeInTheDocument();
    expect(screen.queryByText("Leave Days by Status")).toBeNull();
  });
  it("renders leave history with humanised causes and dash fallbacks", () => {
    const d = baseDossier();
    d.leaveEvents = [
      {
        cause: "leave_applied",
        actor: null,
        reason: null,
        dates: "{2026-11-20,2026-11-22}",
        createdAt: null,
      },
    ];
    render(<LeaveEventsSection d={d} />);
    expect(screen.getByText("Leave applied")).toBeInTheDocument();
    expect(screen.getByText("20 Nov 2026 – 22 Nov 2026")).toBeInTheDocument();
    expect(within(screen.getByRole("table")).getAllByText("—")).toHaveLength(2);
    expect(screen.getByText("1")).toBeInTheDocument();
  });
});
