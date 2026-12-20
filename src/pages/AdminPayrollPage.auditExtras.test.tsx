import { describe, expect, it } from "bun:test";
import { screen } from "@testing-library/react";
import { payroll, renderPayrollAt, setUpPayrollPageTests } from "../testing/payrollPageKit";
import { team } from "../testing/employeesPageKit";
import type { AuditEntryView } from "../features/admin/payrollRunApi";

// The audit tab's wording for the extra-payment actions (epic 28): what the
// owner reads for staging, repeats, skips and carried recoveries.

setUpPayrollPageTests();

let seq = 0;
function entry(action: string, details: Record<string, unknown>): AuditEntryView {
  return {
    id: `a-${seq++}`,
    createdAt: "2026-11-19T06:30:00.000Z",
    actorId: "u-owner",
    action: `payroll.${action}`,
    targetUserId: null,
    details,
  };
}

/** Gives the seeded team real membership ids, as the BE's members carry. */
function seedMemberships() {
  team.rows = team.rows.map((m) => ({ ...m, membershipId: `m-${m.userId}` }));
}

async function open(entries: AuditEntryView[]) {
  seedMemberships();
  payroll.runs.audit = entries;
  renderPayrollAt("/admin/company/payroll?tab=audit");
  await screen.findAllByText(/Ravi Kumar/);
}

describe("Audit: extra-payment actions", () => {
  it("offcycle_staged reads as 'Extra payment added' with the reason and signed amount", async () => {
    await open([entry("offcycle_staged", { label: "Festival bonus", amount: 5000 })]);
    expect(screen.getByText("Extra payment added")).toBeTruthy();
    expect(screen.getByText(/Festival bonus – ₹5,000.00/)).toBeTruthy();
  });

  it("offcycle_repeat_staged reads as a repeating payment with its span", async () => {
    await open([
      entry("offcycle_repeat_staged", {
        label: "Allowance",
        amount: "1000.00",
        firstMonth: "2026-11",
        lastMonth: "2027-01",
      }),
    ]);
    expect(screen.getByText("Repeating extra payment added")).toBeTruthy();
    expect(
      screen.getByText(/Allowance – ₹1,000.00 a month – November 2026 to January 2027/),
    ).toBeTruthy();
  });

  it("offcycle_repeat_cancelled says '1 month' (singular) for one month", async () => {
    await open([
      entry("offcycle_repeat_cancelled", {
        label: "Allowance",
        months: ["2026-12"],
        total: "1000.00",
      }),
    ]);
    expect(screen.getByText("Repeating extra payment cancelled")).toBeTruthy();
    expect(screen.getByText(/Allowance – 1 month – ₹1,000.00/)).toBeTruthy();
  });

  it("offcycle_repeat_cancelled says 'N months' (plural) for several", async () => {
    await open([
      entry("offcycle_repeat_cancelled", {
        label: "Allowance",
        months: ["2026-12", "2027-01", "2027-02"],
        total: "3000.00",
      }),
    ]);
    expect(screen.getByText(/Allowance – 3 months – ₹3,000.00/)).toBeTruthy();
  });

  it("offcycle_repeat_cancelled with no months never says '0 months'", async () => {
    await open([entry("offcycle_repeat_cancelled", { label: "Allowance", months: [] })]);
    expect(screen.getByText(/Allowance$/)).toBeTruthy();
    expect(screen.queryByText(/0 months/)).toBeNull();
  });

  it("offcycle_skipped names the employee by membershipId and gives the reason", async () => {
    await open([
      entry("offcycle_skipped", {
        membershipId: "m-u-a",
        label: "Bonus",
        amount: 2000,
        reason: "not_configured",
      }),
    ]);
    expect(screen.getByText("Extra payment skipped by the salary run")).toBeTruthy();
    expect(screen.getByText(/Asha V – Bonus – ₹2,000.00 – No salary structure/)).toBeTruthy();
  });

  it("offcycle_skipped for a left employee says 'No longer an active employee'", async () => {
    await open([
      entry("offcycle_skipped", {
        membershipId: "m-u-b",
        label: "Bonus",
        amount: 2000,
        reason: "not_active_employee",
      }),
    ]);
    expect(
      screen.getByText(/Bunty R – Bonus – ₹2,000.00 – No longer an active employee/),
    ).toBeTruthy();
  });

  it("offcycle_skipped for an unknown membership says 'An employee', not a wrong name", async () => {
    await open([
      entry("offcycle_skipped", {
        membershipId: "m-nobody",
        label: "Bonus",
        amount: 2000,
        reason: "empty_window",
      }),
    ]);
    expect(screen.getByText(/An employee – Bonus – ₹2,000.00 – No salary due/)).toBeTruthy();
  });

  it("offcycle_skipped with an unknown reason shows no invented reason", async () => {
    await open([
      entry("offcycle_skipped", { membershipId: "m-u-a", label: "Bonus", reason: "brand_new" }),
    ]);
    expect(screen.getByText(/Asha V – Bonus$/)).toBeTruthy();
    expect(screen.queryByText(/brand_new/)).toBeNull();
  });

  it("recovery_carried names the employee, month and amount", async () => {
    await open([
      entry("recovery_carried", { membershipId: "m-u-a", month: "2026-11", amount: "500.00" }),
    ]);
    expect(screen.getByText("Recovery carried to the next salary")).toBeTruthy();
    expect(screen.getByText(/Asha V – November 2026 – ₹500.00/)).toBeTruthy();
  });
});
