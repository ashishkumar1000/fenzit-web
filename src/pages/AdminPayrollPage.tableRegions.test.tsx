import { describe, expect, it } from "bun:test";
import { screen, within } from "@testing-library/react";
import { payroll, renderPayrollAt, runRow, setUpPayrollPageTests } from "../testing/payrollPageKit";
import type { SalaryRevisionReportRow } from "../features/admin/payrollViews";

setUpPayrollPageTests();

/** Admin boot/auth hydration can take longer than Testing Library's default
 *  1s wait when the suite runs in parallel; these regions render after the
 *  loader settles, so give them the project's slow-path budget. */
const READY = { timeout: 5000 };

const revisionRow: SalaryRevisionReportRow = {
  userId: "u-a",
  employeeName: "Asha V",
  employeeCode: "EMP-002",
  effectiveFrom: "2026-12-01",
  monthlyGross: "20000.00",
  previousFrom: null,
  previousGross: null,
};

describe("Payroll tables: shared focusable scroll regions", () => {
  it("labels the salary revisions table as a focusable region", async () => {
    payroll.revisions = [revisionRow];
    renderPayrollAt("/admin/company/payroll?tab=revisions");
    const region = await screen.findByRole("region", { name: "Salary revisions table" }, READY);
    expect(region).toHaveAttribute("aria-label", "Salary revisions table");
    expect(region).toHaveAttribute("tabindex", "0");
    const table = within(region).getByRole("table", { name: "Salary revisions table" });
    expect(
      within(table)
        .getAllByRole("columnheader")
        .map((cell) => cell.textContent),
    ).toEqual(["Employee", "Starts from", "Monthly gross", "Change"]);
    expect(within(table).getByRole("rowheader", { name: /Asha V/ })).toHaveAttribute(
      "scope",
      "row",
    );
  });

  it("labels the payroll runs history table as a focusable region", async () => {
    payroll.runs.history = [runRow({ month: "2026-11" })];
    renderPayrollAt("/admin/company/payroll?tab=runs");
    const region = await screen.findByRole("region", { name: "Payroll runs table" }, READY);
    expect(region).toHaveAttribute("aria-label", "Payroll runs table");
    expect(region).toHaveAttribute("tabindex", "0");
    expect(within(region).getByRole("table", { name: "Payroll runs table" })).toBeInTheDocument();
    expect(within(region).getByRole("columnheader", { name: "Month" })).toBeInTheDocument();
  });
});
