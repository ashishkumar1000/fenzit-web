import { describe, expect, it } from "bun:test";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { sentRequests } from "../testing/fetchMock";
import { readSession } from "../services/session";
import {
  lastSent,
  payroll,
  renderPayrollAt,
  setUpPayrollPageTests,
} from "../testing/payrollPageKit";
import { fmtDay, istFirstOfMonth } from "../features/admin/format";
import { row, team } from "../testing/employeesPageKit";
import type { PayrollEsiConfigView } from "../features/admin/payrollViews";

/** The fake team rows predate membership ids; the roster maps on them. */
function seedMemberships(): void {
  for (const member of team.rows) {
    (member as { membershipId?: string }).membershipId = `m-${member.userId}`;
  }
}

const esiRow = (over: Partial<PayrollEsiConfigView> = {}): PayrollEsiConfigView => ({
  effectiveFrom: "2026-09-01",
  covered: true,
  employeeRate: "0.7500",
  employerRate: "3.2500",
  wageCeiling: "21000.00",
  dailyWageExemption: "176.00",
  wageBase: "basic",
  rounding: "up",
  updatedAt: "2026-09-01T00:00:00Z",
  ...over,
});

const esiSwitch = () =>
  screen.getByLabelText(
    "Deduct ESI from employees who have an ESI number and are covered",
  ) as HTMLInputElement;

const esiCard = (): HTMLElement => {
  const card = screen.getByRole("heading", { name: "ESI Deduction" }).closest("[data-esi-off]");
  if (!(card instanceof HTMLElement)) throw new Error("the ESI card did not render");
  return card;
};

/** The count pill beside the ESI section's heading (the dialog repeats it). */
const esiExcludedCount = () =>
  within(
    within(esiCard()).getByRole("heading", { name: "Exclusions" }).parentElement as HTMLElement,
  ).getByText(/excluded$/);

async function openRules() {
  renderPayrollAt("/admin/company/payroll?tab=statutory");
  await screen.findByText("ESI Deduction");
  fireEvent.click(screen.getByRole("button", { name: "ESI rules" }));
  return screen.getByRole("dialog", { name: "ESI rules and coverage" });
}

setUpPayrollPageTests();

describe("Payroll: the ESI card", () => {
  it("shows only the switch and its status before the first save", async () => {
    renderPayrollAt("/admin/company/payroll?tab=statutory");
    await screen.findByText("ESI Deduction");

    expect(esiSwitch().checked).toBe(false);
    expect(within(esiCard()).getByText("Not deducting")).toBeInTheDocument();
    // Disabled ESI does not claim a rule set: the table waits until it is on.
    expect(esiCard()).not.toHaveTextContent("Employee share");
    expect(esiCard()).not.toHaveTextContent("ESI is not deducted from anyone right now.");
    expect(esiCard()).not.toHaveTextContent("Manage exclusions");
    // The PF card above is untouched and still names its own policy.
    expect(screen.getByText("PF Deduction")).toBeInTheDocument();
  });

  it("starts a first policy with this salary month, with every field", async () => {
    renderPayrollAt("/admin/company/payroll?tab=statutory");
    await screen.findByText("ESI Deduction");

    fireEvent.click(esiSwitch());

    await waitFor(() =>
      expect(lastSent("/payroll/esi-config", "PUT").body).toEqual({
        effectiveFrom: "2026-11-01",
        covered: true,
        employeeRate: "0.7500",
        employerRate: "3.2500",
        wageCeiling: "21000.00",
        dailyWageExemption: "176.00",
        wageBase: "basic",
        rounding: "up",
      }),
    );
    expect(esiSwitch().checked).toBe(true);
    expect(within(esiCard()).getByText("Deducting")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Exclusions" })).toBeInTheDocument();
  });

  it("reads a legacy mid-month date as the month the run applies", async () => {
    // Rows saved before month-start dating was enforced can carry a mid-month
    // day; the engine applies them from the next month's first day.
    payroll.monthStatus.runnableMonth = "2026-12";
    payroll.esiRows = [esiRow({ effectiveFrom: "2026-11-19" })];
    renderPayrollAt("/admin/company/payroll?tab=statutory");
    await screen.findByText("ESI Deduction");
    expect(esiCard()).toHaveTextContent(`In force from ${fmtDay("2026-12-01")}`);
  });

  it("leaves a mid-month ESI row scheduled when the salary month starts before it", async () => {
    payroll.monthStatus.runnableMonth = "2026-11";
    payroll.esiRows = [esiRow({ effectiveFrom: "2026-11-19" })];
    renderPayrollAt("/admin/company/payroll?tab=statutory");
    await screen.findByText("ESI Deduction");
    expect(esiSwitch().checked).toBe(false);
    expect(within(esiCard()).getByText("Not deducting")).toBeInTheDocument();
    expect(esiCard()).toHaveTextContent(`Rules start from ${fmtDay("2026-12-01")}.`);
  });

  it("turns ESI off from this salary month, keeping its rules", async () => {
    payroll.esiRows = [esiRow()];
    renderPayrollAt("/admin/company/payroll?tab=statutory");
    await screen.findByText("ESI Deduction");
    expect(esiSwitch().checked).toBe(true);

    fireEvent.click(esiSwitch());

    await waitFor(() =>
      expect(lastSent("/payroll/esi-config", "PUT").body).toEqual({
        effectiveFrom: "2026-11-01",
        covered: false,
        employeeRate: "0.7500",
        employerRate: "3.2500",
        wageCeiling: "21000.00",
        dailyWageExemption: "176.00",
        wageBase: "basic",
        rounding: "up",
      }),
    );
  });

  it("shows a refused toggle's own words and snaps the switch back", async () => {
    payroll.refusals = {
      "PUT /esi-config": {
        status: 403,
        body: {
          error_code: "FORBIDDEN",
          message: "Only the company owner can change ESI settings.",
        },
      },
    };
    renderPayrollAt("/admin/company/payroll?tab=statutory");
    await screen.findByText("ESI Deduction");

    fireEvent.click(esiSwitch());
    expect(esiSwitch().checked).toBe(true);
    // A refusal is not a lost session; the person stays signed in.
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Only the company owner can change ESI settings.",
    );
    await waitFor(() => expect(esiSwitch().checked).toBe(false));
    expect(readSession()?.token).toBe("tok-1");
  });

  it("marks a scheduled revision instead of calling it current", async () => {
    payroll.esiRows = [
      esiRow({ effectiveFrom: "2099-01-01", covered: true, employeeRate: "5.0000" }),
    ];
    renderPayrollAt("/admin/company/payroll?tab=statutory");
    await screen.findByText("ESI Deduction");

    expect(esiSwitch().checked).toBe(false);
    expect(esiCard()).not.toHaveTextContent("Employee share");
    expect(esiCard()).toHaveTextContent(`Rules start from ${fmtDay("2099-01-01")}.`);

    // Switching on must apply today's defaults, never the scheduled rates
    // early; the scheduled row stays for its own date.
    fireEvent.click(esiSwitch());
    await waitFor(() =>
      expect(lastSent("/payroll/esi-config", "PUT").body).toMatchObject({
        effectiveFrom: "2026-11-01",
        employeeRate: "0.7500",
        wageBase: "basic",
      }),
    );
  });

  it("keeps the card with a retry when the ESI read fails, never a blank tab", async () => {
    payroll.refusals = {
      "GET /payroll/esi-config": {
        status: 500,
        body: { error_code: "INTERNAL_ERROR", message: "boom" },
      },
    };
    renderPayrollAt("/admin/company/payroll?tab=statutory");

    expect(await screen.findByText("We could not load the ESI settings.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Try Again" })).toBeInTheDocument();
    // PF is a separate slice and still renders.
    expect(screen.getByText("PF Deduction")).toBeInTheDocument();
  });
});

describe("Payroll: the ESI rules dialog", () => {
  it("pre-fills the government figures and says how the rules behave", async () => {
    const dialog = await openRules();

    expect(within(dialog).getByLabelText("Employee share (%)")).toHaveValue("0.7500");
    expect(within(dialog).getByLabelText("Employer share (%)")).toHaveValue("3.2500");
    expect(within(dialog).getByLabelText("Wage ceiling (₹ per month)")).toHaveValue("21000.00");
    expect(within(dialog).getByLabelText("Daily-wage exemption (₹)")).toHaveValue("176.00");
    expect(within(dialog).getByLabelText("Rounding")).toHaveValue("up");
    expect(within(dialog).getByLabelText("Wage base (Gross / Basic)")).toHaveValue("basic");
    expect(within(dialog).getByLabelText("Rules start from")).toHaveValue(istFirstOfMonth(1));
    expect(dialog).toHaveTextContent("No revision yet");

    expect(dialog).toHaveTextContent("We check coverage every month.");
    expect(dialog).toHaveTextContent("Changes apply from the start of the next month.");
    expect(dialog).toHaveTextContent(`Starts from ${fmtDay(istFirstOfMonth(1))}.`);
    expect(dialog).toHaveTextContent("The default wage base is Basic.");
    expect(dialog).toHaveTextContent("Gross");
    expect(dialog).toHaveTextContent("No one");
    expect(dialog).toHaveTextContent(
      "Employees pay ESI only when they have an ESI number and are covered.",
    );
  });

  it("pre-fills the revision in force, not a future one", async () => {
    payroll.esiRows = [
      esiRow({ effectiveFrom: "2026-09-01", employeeRate: "0.7500" }),
      esiRow({ effectiveFrom: "2099-01-01", employeeRate: "5.0000" }),
    ];
    const dialog = await openRules();
    expect(within(dialog).getByLabelText("Employee share (%)")).toHaveValue("0.7500");
    expect(dialog).toHaveTextContent("In force today");
    expect(dialog).toHaveTextContent(fmtDay("2026-09-01"));
  });

  it("resets every field to the government figures, keeping the chosen date", async () => {
    payroll.esiRows = [
      esiRow({
        employeeRate: "1.2500",
        employerRate: "4.0000",
        wageCeiling: "30000.00",
        dailyWageExemption: "200.00",
        wageBase: "gross",
        rounding: "nearest",
      }),
    ];
    const dialog = await openRules();
    fireEvent.change(within(dialog).getByLabelText("Rules start from"), {
      target: { value: "2027-04-01" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Reset to default" }));

    expect(within(dialog).getByLabelText("Employee share (%)")).toHaveValue("0.7500");
    expect(within(dialog).getByLabelText("Employer share (%)")).toHaveValue("3.2500");
    expect(within(dialog).getByLabelText("Wage ceiling (₹ per month)")).toHaveValue("21000.00");
    expect(within(dialog).getByLabelText("Daily-wage exemption (₹)")).toHaveValue("176.00");
    expect(within(dialog).getByLabelText("Rounding")).toHaveValue("up");
    expect(within(dialog).getByLabelText("Wage base (Gross / Basic)")).toHaveValue("basic");
    // Reset only fills the figures; the owner's chosen start date stays.
    expect(within(dialog).getByLabelText("Rules start from")).toHaveValue("2027-04-01");
  });

  it("saves the whole row as a new dated revision and closes", async () => {
    const dialog = await openRules();
    fireEvent.change(within(dialog).getByLabelText("Employee share (%)"), {
      target: { value: "0.75" },
    });
    fireEvent.change(within(dialog).getByLabelText("Wage ceiling (₹ per month)"), {
      target: { value: "20000" },
    });
    fireEvent.change(within(dialog).getByLabelText("Rounding"), {
      target: { value: "nearest" },
    });
    fireEvent.change(within(dialog).getByLabelText("Wage base (Gross / Basic)"), {
      target: { value: "gross" },
    });
    fireEvent.change(within(dialog).getByLabelText("Rules start from"), {
      target: { value: "2027-04-01" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save rules" }));

    await waitFor(() =>
      expect(lastSent("/payroll/esi-config", "PUT").body).toEqual({
        effectiveFrom: "2027-04-01",
        covered: false,
        employeeRate: "0.75",
        employerRate: "3.2500",
        wageCeiling: "20000.00",
        dailyWageExemption: "176.00",
        wageBase: "gross",
        rounding: "nearest",
      }),
    );
    expect(await screen.findByText("ESI settings saved.")).toBeInTheDocument();
    await waitFor(() => expect((dialog as HTMLDialogElement).open).toBe(false));
  });

  it("re-saves identical values without an error (the BE's no-op)", async () => {
    payroll.esiRows = [esiRow()];
    const dialog = await openRules();
    fireEvent.change(within(dialog).getByLabelText("Rules start from"), {
      target: { value: "2026-09-01" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save rules" }));

    await waitFor(() =>
      expect(lastSent("/payroll/esi-config", "PUT").body).toEqual({
        effectiveFrom: "2026-09-01",
        covered: true,
        employeeRate: "0.7500",
        employerRate: "3.2500",
        wageCeiling: "21000.00",
        dailyWageExemption: "176.00",
        wageBase: "basic",
        rounding: "up",
      }),
    );
    expect(within(dialog).queryByRole("alert")).toBeNull();
    await waitFor(() => expect((dialog as HTMLDialogElement).open).toBe(false));
  });

  it.each([
    ["Employee share (%)", "150", "Enter a percentage from 0 to 100, like 0.75."],
    ["Wage ceiling (₹ per month)", "0", "The wage ceiling must be more than zero."],
    ["Daily-wage exemption (₹)", "", "Enter a valid daily-wage exemption."],
  ])("refuses %s = %s before sending anything", async (label, value, copy) => {
    const dialog = await openRules();
    fireEvent.change(within(dialog).getByLabelText(label), { target: { value } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save rules" }));

    expect(await within(dialog).findByText(copy)).toBeInTheDocument();
    expect(sentRequests().some((request) => request.method === "PUT")).toBe(false);
    expect((dialog as HTMLDialogElement).open).toBe(true);
  });

  it("refuses a cleared date and focuses the first bad field", async () => {
    const dialog = await openRules();
    fireEvent.change(within(dialog).getByLabelText("Rules start from"), {
      target: { value: "" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save rules" }));

    expect(
      await within(dialog).findByText("Pick the date the new rules start from."),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(document.activeElement).toBe(within(dialog).getByLabelText("Rules start from")),
    );
    expect(sentRequests().some((request) => request.method === "PUT")).toBe(false);
  });

  it("shows the BE's 422 refusal inside the dialog and keeps the edits", async () => {
    payroll.refusals = {
      "PUT /esi-config": {
        status: 422,
        body: {
          error_code: "VALIDATION_ERROR",
          message: "wageCeiling must be more than zero",
        },
      },
    };
    const dialog = await openRules();
    fireEvent.change(within(dialog).getByLabelText("Wage ceiling (₹ per month)"), {
      target: { value: "20000" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save rules" }));

    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "wageCeiling must be more than zero",
    );
    expect((dialog as HTMLDialogElement).open).toBe(true);
    expect(within(dialog).getByLabelText("Wage ceiling (₹ per month)")).toHaveValue("20000");
  });
});

describe("Payroll: ESI exclusions", () => {
  it("locks every row without an ESI number and never posts it", async () => {
    payroll.esiRows = [esiRow()];
    payroll.esiConfiguredMembershipIds = ["m-u-a"];
    payroll.esiMissingEsiNumberMembershipIds = ["m-u-b"];
    seedMemberships();
    renderPayrollAt("/admin/company/payroll?tab=statutory");
    await screen.findByText("ESI Deduction");
    expect(esiExcludedCount()).toHaveTextContent("0 excluded");

    fireEvent.click(within(esiCard()).getByRole("button", { name: "Manage exclusions" }));
    const dialog = screen.getByRole("dialog", { name: "Employees not covered by ESI" });

    const locked = within(dialog).getByLabelText(
      "Bunty R does not pay ESI — Missing ESI number",
    ) as HTMLInputElement;
    expect(locked.disabled).toBe(true);
    expect(locked.checked).toBe(false);
    expect(within(dialog).getAllByText("Missing ESI number")).toHaveLength(2);
    // The exclusions read can lag the member read; those rows still lock with
    // the honest generic note rather than calling the person covered.
    expect(within(dialog).getAllByText("Missing ESI details")).toHaveLength(2);
    expect(within(dialog).getByLabelText("Do not deduct ESI from Asha V")).toBeInTheDocument();
    // The name is the way to the profile, where the missing number is added.
    expect(within(dialog).getByRole("link", { name: "View Bunty R" }).getAttribute("href")).toBe(
      "/admin/company/employees/u-b?tab=master",
    );
  });

  it("saves one changed employee, closes and confirms with a toast", async () => {
    payroll.esiRows = [esiRow()];
    payroll.esiConfiguredMembershipIds = ["m-u-b"];
    seedMemberships();
    renderPayrollAt("/admin/company/payroll?tab=statutory");
    await screen.findByText("ESI Deduction");

    fireEvent.click(within(esiCard()).getByRole("button", { name: "Manage exclusions" }));
    const dialog = screen.getByRole("dialog", { name: "Employees not covered by ESI" });
    fireEvent.click(within(dialog).getByLabelText("Do not deduct ESI from Bunty R"));
    fireEvent.click(within(dialog).getByRole("button", { name: "Save changes" }));

    await waitFor(() =>
      expect(lastSent("/employees/u-b/esi-exclusion", "PUT").body).toEqual({ excluded: true }),
    );
    expect(await screen.findByText("ESI exclusions saved.")).toBeInTheDocument();
    await waitFor(() => expect((dialog as HTMLDialogElement).open).toBe(false));
  });

  it("saves every changed employee from one roster save", async () => {
    payroll.esiRows = [esiRow()];
    payroll.esiExcludedMembershipIds = ["m-u-b"];
    payroll.esiConfiguredMembershipIds = ["m-u-b", "m-u-e"];
    team.rows.push(row("u-e", "Esha K", "employee", "active"));
    seedMemberships();
    renderPayrollAt("/admin/company/payroll?tab=statutory");
    await screen.findByText("ESI Deduction");
    fireEvent.click(within(esiCard()).getByRole("button", { name: "Manage exclusions" }));
    const dialog = screen.getByRole("dialog", { name: "Employees not covered by ESI" });

    // One comes out of the list, one goes in, one save carries both.
    fireEvent.click(within(dialog).getByLabelText("Do not deduct ESI from Bunty R"));
    fireEvent.click(within(dialog).getByLabelText("Do not deduct ESI from Esha K"));
    fireEvent.click(within(dialog).getByRole("button", { name: "Save changes" }));

    await waitFor(() => {
      const writes = sentRequests().filter(
        (request) => request.method === "PUT" && request.url.includes("/esi-exclusion"),
      );
      expect(writes.map((request) => request.body)).toEqual([
        { excluded: false },
        { excluded: true },
      ]);
      expect(writes.map((request) => request.url)).toEqual([
        expect.stringContaining("/employees/u-b/"),
        expect.stringContaining("/employees/u-e/"),
      ]);
    });
  });

  it("counts only the excluded people the dialog can actually switch", async () => {
    payroll.esiRows = [esiRow()];
    payroll.esiExcludedMembershipIds = ["m-u-b", "m-u-a"];
    // Asha's exclusion is stale: without an ESI number she is never deducted,
    // so it is not a stop the owner made.
    payroll.esiConfiguredMembershipIds = ["m-u-b"];
    seedMemberships();
    renderPayrollAt("/admin/company/payroll?tab=statutory");
    await screen.findByText("ESI Deduction");

    expect(esiExcludedCount()).toHaveTextContent("1 excluded");
    fireEvent.click(within(esiCard()).getByRole("button", { name: "Manage exclusions" }));
    const dialog = screen.getByRole("dialog", { name: "Employees not covered by ESI" });
    expect(within(dialog).getByText("1 excluded after saving")).toBeInTheDocument();
    expect(
      (within(dialog).getByLabelText("Do not deduct ESI from Bunty R") as HTMLInputElement).checked,
    ).toBe(true);
  });

  it("filters the roster by who can be deducted and who cannot", async () => {
    payroll.esiRows = [esiRow()];
    payroll.esiConfiguredMembershipIds = ["m-u-a"];
    seedMemberships();
    renderPayrollAt("/admin/company/payroll?tab=statutory");
    await screen.findByText("ESI Deduction");
    fireEvent.click(within(esiCard()).getByRole("button", { name: "Manage exclusions" }));
    const dialog = screen.getByRole("dialog", { name: "Employees not covered by ESI" });

    fireEvent.click(within(dialog).getByRole("button", { name: "With ESI number" }));
    expect(within(dialog).getByText("Asha V")).toBeInTheDocument();
    expect(within(dialog).queryByText("Bunty R")).toBeNull();

    fireEvent.click(within(dialog).getByRole("button", { name: "Missing ESI number" }));
    expect(within(dialog).queryByText("Asha V")).toBeNull();
    expect(within(dialog).getByText("Bunty R")).toBeInTheDocument();

    fireEvent.change(within(dialog).getByLabelText("Search employee"), {
      target: { value: "Asha" },
    });
    expect(within(dialog).getByText("No one matches")).toBeInTheDocument();
    expect(within(dialog).getByText("Try a different name or employee code.")).toBeInTheDocument();

    fireEvent.change(within(dialog).getByLabelText("Search employee"), {
      target: { value: "" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "All" }));
    expect(within(dialog).getByText("Asha V")).toBeInTheDocument();
    expect(within(dialog).getByText("Bunty R")).toBeInTheDocument();
  });

  it("draws the empty state when no one has an ESI number", async () => {
    payroll.esiRows = [esiRow()];
    seedMemberships();
    renderPayrollAt("/admin/company/payroll?tab=statutory");
    await screen.findByText("ESI Deduction");
    fireEvent.click(within(esiCard()).getByRole("button", { name: "Manage exclusions" }));
    const dialog = screen.getByRole("dialog", { name: "Employees not covered by ESI" });

    fireEvent.click(within(dialog).getByRole("button", { name: "With ESI number" }));
    expect(within(dialog).getByText("No employees have an ESI number")).toBeInTheDocument();
    expect(
      within(dialog).getByText("Add an ESI number in an employee's profile to include them here."),
    ).toBeInTheDocument();
  });

  it("draws the opposite empty state when everyone has an ESI number", async () => {
    payroll.esiRows = [esiRow()];
    payroll.esiConfiguredMembershipIds = ["m-u-admin", "m-u-viewer", "m-u-a", "m-u-b"];
    seedMemberships();
    renderPayrollAt("/admin/company/payroll?tab=statutory");
    await screen.findByText("ESI Deduction");
    fireEvent.click(within(esiCard()).getByRole("button", { name: "Manage exclusions" }));
    const dialog = screen.getByRole("dialog", { name: "Employees not covered by ESI" });

    fireEvent.click(within(dialog).getByRole("button", { name: "Missing ESI number" }));
    expect(within(dialog).getByText("Everyone has an ESI number")).toBeInTheDocument();
    expect(
      within(dialog).getByText("ESI can apply to every employee on the pay roster."),
    ).toBeInTheDocument();
  });

  it("keeps a 422 refusal in the dialog with the owner's toggles intact", async () => {
    payroll.refusals = {
      "PUT /esi-exclusion": {
        status: 422,
        body: {
          error_code: "VALIDATION_ERROR",
          message: "This employee has no ESI number, so ESI cannot be stopped.",
        },
      },
    };
    payroll.esiRows = [esiRow()];
    payroll.esiConfiguredMembershipIds = ["m-u-b"];
    seedMemberships();
    renderPayrollAt("/admin/company/payroll?tab=statutory");
    await screen.findByText("ESI Deduction");
    fireEvent.click(within(esiCard()).getByRole("button", { name: "Manage exclusions" }));
    const dialog = screen.getByRole("dialog", { name: "Employees not covered by ESI" });

    fireEvent.click(within(dialog).getByLabelText("Do not deduct ESI from Bunty R"));
    fireEvent.click(within(dialog).getByRole("button", { name: "Save changes" }));

    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "This employee has no ESI number, so ESI cannot be stopped.",
    );
    expect((dialog as HTMLDialogElement).open).toBe(true);
    expect(
      (within(dialog).getByLabelText("Do not deduct ESI from Bunty R") as HTMLInputElement).checked,
    ).toBe(true);
  });

  it("stops a roster save at the first refusal and keeps the dialog", async () => {
    payroll.refusals = {
      "PUT /esi-exclusion": {
        status: 422,
        body: {
          error_code: "VALIDATION_ERROR",
          message: "This employee has no ESI number, so ESI cannot be stopped.",
        },
      },
    };
    payroll.esiRows = [esiRow()];
    payroll.esiConfiguredMembershipIds = ["m-u-a", "m-u-b"];
    seedMemberships();
    renderPayrollAt("/admin/company/payroll?tab=statutory");
    await screen.findByText("ESI Deduction");
    fireEvent.click(within(esiCard()).getByRole("button", { name: "Manage exclusions" }));
    const dialog = screen.getByRole("dialog", { name: "Employees not covered by ESI" });

    fireEvent.click(within(dialog).getByLabelText("Do not deduct ESI from Asha V"));
    fireEvent.click(within(dialog).getByLabelText("Do not deduct ESI from Bunty R"));
    fireEvent.click(within(dialog).getByRole("button", { name: "Save changes" }));

    expect(await within(dialog).findByRole("alert")).toHaveTextContent(/has no ESI number/);
    // The first refusal stops the loop; the second employee is never sent.
    const writes = sentRequests().filter(
      (request) => request.method === "PUT" && request.url.includes("/esi-exclusion"),
    );
    expect(writes).toHaveLength(1);
    expect((dialog as HTMLDialogElement).open).toBe(true);
  });

  it("keeps the card usable when the exclusions read fails", async () => {
    payroll.esiRows = [esiRow()];
    payroll.refusals = {
      "GET /payroll/esi-exclusions": {
        status: 500,
        body: { error_code: "INTERNAL_ERROR", message: "boom" },
      },
    };
    renderPayrollAt("/admin/company/payroll?tab=statutory");
    await screen.findByText("ESI Deduction");

    expect(await screen.findByText("We could not load the ESI exclusions.")).toBeInTheDocument();
    expect(screen.getByText("ESI Deduction")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "ESI rules" })).toBeInTheDocument();
  });

  it("disables a row the admin may not pay-edit, with the reason", async () => {
    payroll.esiRows = [esiRow()];
    payroll.esiConfiguredMembershipIds = ["m-u-a", "m-u-f"];
    const blocked = row("u-f", "Farah K", "employee", "active");
    (blocked as { canEditPay?: boolean }).canEditPay = false;
    team.rows.push(blocked);
    seedMemberships();
    renderPayrollAt("/admin/company/payroll?tab=statutory");
    await screen.findByText("ESI Deduction");
    fireEvent.click(within(esiCard()).getByRole("button", { name: "Manage exclusions" }));
    const dialog = screen.getByRole("dialog", { name: "Employees not covered by ESI" });

    const sw = within(dialog).getByLabelText(
      "Cannot change ESI for Farah K — Only the first admin above them or the owner can change this",
    ) as HTMLInputElement;
    expect(sw.disabled).toBe(true);
    expect(
      within(dialog).getByText("Only the first admin above them or the owner can change this"),
    ).toBeInTheDocument();
  });
});
