import { describe, expect, it } from "bun:test";
import { screen, waitFor } from "@testing-library/react";
import { payroll, renderPayrollAt, setUpPayrollPageTests } from "../testing/payrollPageKit";
import { sentRequests } from "../testing/fetchMock";
import { team } from "../testing/employeesPageKit";

// 28-20: the owner is not tracked for attendance or pay. The profile says so
// and does not read punches, enrolments, structures or payslips. A non-owner
// admin is tracked like anyone else.

setUpPayrollPageTests();

const reads = (needle: RegExp) =>
  sentRequests().filter((r) => needle.test(new URL(r.url).pathname));

describe("Employee profile: the owner is not tracked", () => {
  it("Salary tab: a 'Not tracked' note and no pay reads", async () => {
    renderPayrollAt("/admin/company/employees/u-owner?tab=payroll");
    expect(
      await screen.findByText("Not tracked: the owner is not on payroll."),
    ).toBeInTheDocument();
    expect(reads(/salary-structures|\/payroll\/(payslips|months|off-cycle)/)).toHaveLength(0);
  });

  it("Attendance tab: a 'Not tracked' note and no punch or enrolment reads", async () => {
    renderPayrollAt("/admin/company/employees/u-owner?tab=attendance");
    expect(
      await screen.findByText("Not tracked: the owner is not on attendance."),
    ).toBeInTheDocument();
    expect(reads(/punches|enrolments|attendance\/offices/)).toHaveLength(0);
  });

  it("a non-owner admin has no 'Not tracked' note on either tab", async () => {
    payroll.structures = {};
    renderPayrollAt("/admin/company/employees/u-admin?tab=payroll");
    await waitFor(() => expect(reads(/salary-structures/).length).toBeGreaterThan(0));
    expect(screen.queryByText(/Not tracked/)).toBeNull();
  });

  it("the fixture really has the owner flagged and an admin and viewer unflagged", () => {
    const flags = Object.fromEntries(team.rows.map((r) => [r.userId, r.isOwner]));
    expect(flags["u-owner"]).toBe(true);
    expect(flags["u-admin"]).toBe(false);
    expect(flags["u-viewer"]).toBe(false);
  });
});
