import { describe, expect, it } from "bun:test";
import { fireEvent, screen } from "@testing-library/react";
import {
  lastSent,
  payroll,
  renderPayrollAt,
  setUpPayrollPageTests,
} from "../testing/payrollPageKit";
import { fmtDay } from "../features/admin/format";
import type { SalaryRevisionReportRow } from "../features/admin/payrollViews";

setUpPayrollPageTests();

const row = (overrides: Partial<SalaryRevisionReportRow> = {}): SalaryRevisionReportRow => ({
  userId: "u-a",
  employeeName: "Asha V",
  employeeCode: "EMP-002",
  effectiveFrom: "2026-12-01",
  monthlyGross: "20000.00",
  previousFrom: null,
  previousGross: null,
  ...overrides,
});

describe("Payroll: the company-wide salary revisions report", () => {
  it("lists a month's revisions with the pay each brings and the pay it replaces", async () => {
    payroll.revisions = [
      row(),
      row({
        userId: "u-b",
        employeeName: "Bala K",
        employeeCode: "EMP-003",
        monthlyGross: "12000.00",
        previousFrom: "2026-09-01",
        previousGross: "10000.00",
      }),
    ];
    renderPayrollAt("/admin/company/payroll?tab=revisions");

    // The person is the way into their own revision list.
    const person = await screen.findByRole("link", { name: /Asha V/ });
    expect(person.getAttribute("href")).toContain(
      "tab=structures&employee=u-a&revision=2026-12-01",
    );
    expect(screen.getByRole("link", { name: /Bala K/ })).toBeTruthy();
    expect(screen.getAllByText(fmtDay("2026-12-01")).length).toBeGreaterThan(0);
    expect(screen.getByText("₹12,000.00")).toBeTruthy();
    // A change states both the difference and what it replaced.
    expect(screen.getByText(/\+₹2,000\.00/)).toBeTruthy();
    expect(screen.getByText(/was ₹10,000\.00 since/)).toBeTruthy();
    // A first salary is named, not compared against nothing.
    expect(screen.getByText("First salary")).toBeTruthy();
  });

  it("is reachable from the tab strip, not only by address", async () => {
    renderPayrollAt("/admin/company/payroll?tab=components");
    await screen.findByText("Basic salary");
    fireEvent.click(screen.getByRole("link", { name: "Revisions" }));

    expect(await screen.findByText(/See every salary change/)).toBeTruthy();
  });

  it("reads the month from the address and prints it as a month", async () => {
    renderPayrollAt("/admin/company/payroll?tab=revisions&month=2027-01");

    expect(await screen.findByText("January 2027")).toBeTruthy();
    expect(lastSent("/payroll/salary-revisions").url).toContain("month=2027-01");
  });

  it("says when no revision starts in the month", async () => {
    renderPayrollAt("/admin/company/payroll?tab=revisions&month=2027-01");

    expect(await screen.findByText("No salary revision starts in January 2027.")).toBeTruthy();
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("never guesses a gross for a structure that no longer adds up", async () => {
    payroll.revisions = [row({ monthlyGross: null })];
    renderPayrollAt("/admin/company/payroll?tab=revisions");

    expect(await screen.findByText(/Does not add up/)).toBeTruthy();
    expect(screen.queryByText("₹0.00")).toBeNull();
  });

  it("shows the failure line with a retry when the report cannot be read", async () => {
    payroll.refusals["GET /payroll/salary-revisions"] = {
      body: { error_code: "INTERNAL_SERVER_ERROR", message: "boom" },
      status: 500,
    };
    renderPayrollAt("/admin/company/payroll?tab=revisions");

    expect(await screen.findByText("We could not load the salary revisions.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Try Again" })).toBeTruthy();
  });

  it("offers the salary month back when another month is shown", async () => {
    renderPayrollAt("/admin/company/payroll?tab=revisions&month=2027-01");

    const back = await screen.findByRole("link", { name: /Back to/ });
    expect(back.getAttribute("href")).toContain(`month=${payroll.monthStatus.runnableMonth}`);
  });
});
