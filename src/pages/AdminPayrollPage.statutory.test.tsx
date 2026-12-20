import { describe, expect, it } from "bun:test";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { sentRequests } from "../testing/fetchMock";
import {
  lastSent,
  payroll,
  renderPayrollAt,
  setUpPayrollPageTests,
} from "../testing/payrollPageKit";
import { fmtDay } from "../features/admin/format";
import { row, team } from "../testing/employeesPageKit";

const pfSwitch = () =>
  screen.getByLabelText(
    "Deduct PF from employees who have a PF account number and a UAN",
  ) as HTMLInputElement;

/** The count pill beside the Exclusions heading (the dialog footer repeats it). */
const excludedCount = () =>
  within(screen.getByRole("heading", { name: "Exclusions" }).parentElement!).getByText(/excluded$/);

setUpPayrollPageTests();

/** The fake team rows predate membership ids; the roster maps on them. */
function seedMemberships(): void {
  for (const member of team.rows) {
    (member as { membershipId?: string }).membershipId = `m-${member.userId}`;
  }
}

const config = (covered: boolean, effectiveFrom = "2026-09-01") => ({
  effectiveFrom,
  covered,
  updatedAt: "2026-01-01T00:00:00Z",
});

describe("Payroll: the statutory tab", () => {
  it("names the policy in force and how many people sit outside it", async () => {
    payroll.pfRows = [config(true)];
    // Bunty and Chetan carry both numbers and are stopped; Asha is on file
    // but covered, and Dev's stored exclusion is not "right now" because he
    // is deactivated.
    team.rows.push(row("u-c", "Chetan K", "employee", "active"));
    team.rows.push(row("u-d", "Dev Rao", "employee", "deactivated"));
    payroll.pfExcludedMembershipIds = ["m-u-b", "m-u-c", "m-u-d"];
    payroll.pfConfiguredMembershipIds = ["m-u-a", "m-u-b", "m-u-c"];
    seedMemberships();
    renderPayrollAt("/admin/company/payroll?tab=statutory");

    await screen.findByText("PF Deduction");
    expect(pfSwitch().checked).toBe(true);
    expect(screen.getByText("Deducting")).toBeInTheDocument();
    // The count comes from the exclusions on file, not from a guess.
    expect(excludedCount()).toHaveTextContent("2 excluded");
  });

  it("opens the rules dialog from the chip and closes it with Got it", async () => {
    payroll.pfRows = [config(false)];
    renderPayrollAt("/admin/company/payroll?tab=statutory");
    await screen.findByText("PF Deduction");

    fireEvent.click(screen.getByRole("button", { name: "PF rules" }));

    const dialog = screen.getByRole("dialog", { name: "PF rules and coverage" });
    expect(dialog).toBeTruthy();
    expect(dialog).toHaveTextContent("12% of Basic Salary");
    expect(dialog).toHaveTextContent("As per government rules");
    expect(dialog).toHaveTextContent(
      "Deduct PF only for employees with a PF account number and a UAN.",
    );
    expect(dialog).toHaveTextContent("Needs a PF account number and a UAN");
    expect(dialog).toHaveTextContent("Both, or no PF is deducted");
    expect(dialog).toHaveTextContent("No one");
    expect(dialog).toHaveTextContent(`Starts from${fmtDay("2026-09-01")}`);

    // The primary way out takes focus, not the corner close button.
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole("button", { name: "Got it" })),
    );
    fireEvent.click(screen.getByRole("button", { name: "Got it" }));
    expect((dialog as HTMLDialogElement).open).toBe(false);
  });

  it("saves the flipped policy on the switch, dated this salary month's start", async () => {
    payroll.pfRows = [config(true)];
    renderPayrollAt("/admin/company/payroll?tab=statutory");
    await screen.findByText("PF Deduction");
    expect(pfSwitch().checked).toBe(true);

    fireEvent.click(
      screen.getByLabelText("Deduct PF from employees who have a PF account number and a UAN"),
    );
    expect(pfSwitch().checked).toBe(false);

    await waitFor(() =>
      expect(lastSent("/payroll/pf-config", "PUT").body).toEqual({
        effectiveFrom: "2026-11-01",
        covered: false,
      }),
    );
    // The switch is the whole control: no Save button to press after it.
    expect(screen.queryByRole("button", { name: /Save PF Deduction/ })).toBeNull();
  });

  it("starts a first policy with this salary month's start", async () => {
    renderPayrollAt("/admin/company/payroll?tab=statutory");
    await screen.findByText("PF Deduction");

    fireEvent.click(
      screen.getByLabelText("Deduct PF from employees who have a PF account number and a UAN"),
    );

    await waitFor(() =>
      expect(lastSent("/payroll/pf-config", "PUT").body).toEqual({
        effectiveFrom: "2026-11-01",
        covered: true,
      }),
    );
  });

  it("names the salary month's start date a first policy will start from", async () => {
    renderPayrollAt("/admin/company/payroll?tab=statutory");
    await screen.findByText("PF Deduction");
    fireEvent.click(screen.getByRole("button", { name: "PF rules" }));
    expect(screen.getByRole("dialog")).toHaveTextContent(`Starts from${fmtDay("2026-11-01")}`);
  });

  it("opens the roster in one modal and saves the changed employees", async () => {
    payroll.pfRows = [config(true)];
    payroll.pfExcludedMembershipIds = ["m-u-b"];
    payroll.pfConfiguredMembershipIds = ["m-u-b"];
    payroll.pfMissingPfAccountMembershipIds = ["m-u-a"];
    seedMemberships();

    renderPayrollAt("/admin/company/payroll?tab=statutory");
    await screen.findByText("PF Deduction");
    expect(excludedCount()).toHaveTextContent("1 excluded");

    fireEvent.click(screen.getByRole("button", { name: "Manage exclusions" }));
    const dialog = screen.getByRole("dialog", { name: "Employees not covered by PF" });
    expect(within(dialog).getByText("Bunty R")).toBeTruthy();
    // Asha has a UAN but no PF account number, and her row is locked.
    expect(within(dialog).getByText("Missing PF account number")).toBeTruthy();
    expect(within(dialog).queryByLabelText(/Do not deduct PF from Asha/)).toBeNull();
    const lockedSwitch = within(dialog).getByLabelText(
      "Asha V does not pay PF — Missing PF account number",
    ) as HTMLInputElement;
    expect(lockedSwitch.disabled).toBe(true);
    expect(lockedSwitch.checked).toBe(false);
    // The name is the way to the profile, where the number is edited.
    expect(within(dialog).getByRole("link", { name: "View Asha V" }).getAttribute("href")).toBe(
      "/admin/company/employees/u-a?tab=master",
    );

    fireEvent.change(within(dialog).getByLabelText("Search employee"), {
      target: { value: "Bunty" },
    });
    expect(within(dialog).queryByText("Asha V")).toBeNull();

    // Bunty is excluded already; turn it off and save the one change.
    fireEvent.click(within(dialog).getByLabelText("Do not deduct PF from Bunty R"));
    fireEvent.click(within(dialog).getByRole("button", { name: "Save changes" }));

    await waitFor(() =>
      expect(lastSent("/payroll/employees/u-b/pf-exclusion", "PUT").body).toEqual({
        excluded: false,
      }),
    );
    expect(await screen.findByText("PF exclusions saved.")).toBeTruthy();
    await waitFor(() => expect((dialog as HTMLDialogElement).open).toBe(false));
  });

  it("filters the roster by who can be deducted and who cannot", async () => {
    payroll.pfRows = [config(true)];
    payroll.pfConfiguredMembershipIds = ["m-u-a"];
    seedMemberships();

    renderPayrollAt("/admin/company/payroll?tab=statutory");
    await screen.findByText("PF Deduction");
    fireEvent.click(screen.getByRole("button", { name: "Manage exclusions" }));
    const dialog = screen.getByRole("dialog", { name: "Employees not covered by PF" });

    // Both numbers: only the person PF can apply to.
    fireEvent.click(within(dialog).getByRole("button", { name: "With PF details" }));
    expect(within(dialog).getByText("Asha V")).toBeTruthy();
    expect(within(dialog).queryByText("Bunty R")).toBeNull();

    // Missing a number: everyone the rule locks, never the eligible person.
    fireEvent.click(within(dialog).getByRole("button", { name: "Missing PF details" }));
    expect(within(dialog).queryByText("Asha V")).toBeNull();
    expect(within(dialog).getByText("Bunty R")).toBeTruthy();

    // The filter and the search narrow together.
    fireEvent.change(within(dialog).getByLabelText("Search employee"), {
      target: { value: "Asha" },
    });
    expect(within(dialog).getByText("No one matches")).toBeTruthy();
    expect(within(dialog).getByText("Try a different name or employee code.")).toBeTruthy();

    // All clears the view filter, not the search.
    fireEvent.change(within(dialog).getByLabelText("Search employee"), {
      target: { value: "" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "All" }));
    expect(within(dialog).getByText("Asha V")).toBeTruthy();
  });

  it("draws the empty state when no one has both numbers", async () => {
    payroll.pfRows = [config(true)];
    seedMemberships();

    renderPayrollAt("/admin/company/payroll?tab=statutory");
    await screen.findByText("PF Deduction");
    fireEvent.click(screen.getByRole("button", { name: "Manage exclusions" }));
    const dialog = screen.getByRole("dialog", { name: "Employees not covered by PF" });

    fireEvent.click(within(dialog).getByRole("button", { name: "With PF details" }));
    expect(within(dialog).getByText("No employee has both numbers")).toBeTruthy();
    expect(
      within(dialog).getByText(
        "Add a PF account number and a UAN in an employee's profile to include them here.",
      ),
    ).toBeTruthy();
  });

  it("saves every changed employee from one roster save", async () => {
    payroll.pfRows = [config(true)];
    payroll.pfExcludedMembershipIds = ["m-u-b"];
    payroll.pfConfiguredMembershipIds = ["m-u-b", "m-u-e"];
    team.rows.push(row("u-e", "Esha K", "employee", "active"));
    seedMemberships();

    renderPayrollAt("/admin/company/payroll?tab=statutory");
    await screen.findByText("PF Deduction");
    fireEvent.click(screen.getByRole("button", { name: "Manage exclusions" }));
    const dialog = screen.getByRole("dialog", { name: "Employees not covered by PF" });

    // One comes out of the list, one goes in, one save carries both.
    fireEvent.click(within(dialog).getByLabelText("Do not deduct PF from Bunty R"));
    fireEvent.click(within(dialog).getByLabelText("Do not deduct PF from Esha K"));
    fireEvent.click(within(dialog).getByRole("button", { name: "Save changes" }));

    await waitFor(() => {
      const writes = sentRequests().filter(
        (request) => request.method === "PUT" && request.url.includes("/pf-exclusion"),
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

  it("surfaces a refused roster save", async () => {
    payroll.refusals = {
      "PUT /pf-exclusion": {
        status: 403,
        body: {
          error_code: "FORBIDDEN",
          message:
            "Only the company owner or the admin above this employee can change their PF setting.",
        },
      },
    };
    payroll.pfRows = [config(true)];
    payroll.pfConfiguredMembershipIds = ["m-u-b"];
    seedMemberships();

    renderPayrollAt("/admin/company/payroll?tab=statutory");
    await screen.findByText("PF Deduction");
    fireEvent.click(screen.getByRole("button", { name: "Manage exclusions" }));
    const dialog = screen.getByRole("dialog", { name: "Employees not covered by PF" });
    fireEvent.click(within(dialog).getByLabelText("Do not deduct PF from Bunty R"));
    fireEvent.click(within(dialog).getByRole("button", { name: "Save changes" }));

    // The refusal keeps the dialog open, so its reason must be inside it.
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(/Only the company owner/);
    // The roster stays open with the toggles so the refusal costs no rework.
    expect((dialog as HTMLDialogElement).open).toBe(true);
  });

  it("follows the newest revision on file", async () => {
    payroll.pfRows = [config(true, "2026-09-01"), config(false, "2026-11-01")];
    renderPayrollAt("/admin/company/payroll?tab=statutory");
    await screen.findByText("PF Deduction");
    await waitFor(() => expect(pfSwitch().checked).toBe(false));
    fireEvent.click(screen.getByRole("button", { name: "PF rules" }));
    expect(screen.getByRole("dialog")).toHaveTextContent(`Starts from${fmtDay("2026-11-01")}`);
    fireEvent.click(screen.getByRole("button", { name: "Got it" }));

    fireEvent.click(screen.getByLabelText(/Deduct PF/));
    await waitFor(() =>
      expect(lastSent("/payroll/pf-config", "PUT").body).toEqual({
        effectiveFrom: "2026-11-01",
        covered: true,
      }),
    );
  });

  it("snaps the switch back when the policy save is refused", async () => {
    payroll.pfRows = [config(true)];
    payroll.refusals = {
      "PUT /pf-config": {
        status: 403,
        body: {
          error_code: "FORBIDDEN",
          message: "Only the company owner can change the PF setting.",
        },
      },
    };
    renderPayrollAt("/admin/company/payroll?tab=statutory");
    await screen.findByText("PF Deduction");
    expect(pfSwitch().checked).toBe(true);

    fireEvent.click(pfSwitch());
    expect(pfSwitch().checked).toBe(false);
    // A refusal drops the preview back to the stored policy.
    await waitFor(() => expect(pfSwitch().checked).toBe(true));
    expect(await screen.findByRole("alert")).toHaveTextContent(/Only the company owner/);
  });

  it("shows the policy in force for this salary month, not a scheduled future revision", async () => {
    payroll.pfRows = [config(true, "2026-09-01"), config(false, "2099-01-01")];
    renderPayrollAt("/admin/company/payroll?tab=statutory");
    await screen.findByText("PF Deduction");
    expect(pfSwitch().checked).toBe(true);

    fireEvent.click(pfSwitch());
    await waitFor(() =>
      expect(lastSent("/payroll/pf-config", "PUT").body).toEqual({
        effectiveFrom: "2026-11-01",
        covered: false,
      }),
    );
  });

  it("disables a row the admin may not pay-edit, with the reason", async () => {
    payroll.pfRows = [config(true)];
    payroll.pfConfiguredMembershipIds = ["m-u-a", "m-u-f"];
    const blocked = row("u-f", "Farah K", "employee", "active");
    (blocked as { canEditPay?: boolean }).canEditPay = false;
    team.rows.push(blocked);
    seedMemberships();

    renderPayrollAt("/admin/company/payroll?tab=statutory");
    await screen.findByText("PF Deduction");
    fireEvent.click(screen.getByRole("button", { name: "Manage exclusions" }));
    const dialog = screen.getByRole("dialog", { name: "Employees not covered by PF" });
    const sw = within(dialog).getByLabelText(
      "Cannot change PF for Farah K — Only the first admin above them or the owner can change this",
    ) as HTMLInputElement;
    expect(sw.disabled).toBe(true);
    expect(
      within(dialog).getByText("Only the first admin above them or the owner can change this"),
    ).toBeTruthy();
  });

  it("shows the empty state when everyone has both numbers", async () => {
    payroll.pfRows = [config(true)];
    payroll.pfConfiguredMembershipIds = ["m-u-admin", "m-u-viewer", "m-u-a", "m-u-b"];
    seedMemberships();

    renderPayrollAt("/admin/company/payroll?tab=statutory");
    await screen.findByText("PF Deduction");
    fireEvent.click(screen.getByRole("button", { name: "Manage exclusions" }));
    const dialog = screen.getByRole("dialog", { name: "Employees not covered by PF" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Missing PF details" }));
    expect(within(dialog).getByText("Everyone has both numbers")).toBeTruthy();
    expect(
      within(dialog).getByText("PF can apply to every employee on the pay roster."),
    ).toBeTruthy();
  });

  it("keeps the card with a retry when the exclusions read fails", async () => {
    payroll.pfRows = [config(true)];
    payroll.refusals = {
      "GET /payroll/pf-exclusions": {
        status: 500,
        body: { error_code: "INTERNAL_ERROR", message: "boom" },
      },
    };
    renderPayrollAt("/admin/company/payroll?tab=statutory");
    await screen.findByText("PF Deduction");

    expect(await screen.findByText("We could not load the PF exclusions.")).toBeTruthy();
    expect(screen.getByRole("alert")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Try Again" })).toBeTruthy();
    // The policy switch above it still works.
    expect(screen.getByRole("button", { name: "PF rules" })).toBeTruthy();
  });

  it("mutes PF Deduction and hides the exclusions while PF is off", async () => {
    renderPayrollAt("/admin/company/payroll?tab=statutory");
    await screen.findByText("PF Deduction");

    expect(
      screen
        .getByRole("heading", { name: "PF Deduction" })
        .closest("div[data-pf-off]")
        ?.getAttribute("data-pf-off"),
    ).toBe("true");
    expect(screen.queryByRole("heading", { name: "Exclusions" })).toBeNull();

    // The switch is the way back and is never disabled by the theme.
    fireEvent.click(
      screen.getByLabelText("Deduct PF from employees who have a PF account number and a UAN"),
    );
    expect(
      screen
        .getByRole("heading", { name: "PF Deduction" })
        .closest("div[data-pf-off]")
        ?.getAttribute("data-pf-off"),
    ).toBe("false");
    expect(screen.getByRole("heading", { name: "Exclusions" })).toBeTruthy();
  });

  it("says exactly which number is missing and never posts a locked exclusion", async () => {
    payroll.pfRows = [config(true)];
    // Asha has a stale exclusion from before the rule changed; with no PF
    // account number she is never deducted, so the row reads covered.
    payroll.pfExcludedMembershipIds = ["m-u-a"];
    payroll.pfConfiguredMembershipIds = ["m-u-b"];
    payroll.pfMissingUanMembershipIds = ["m-u-a"];
    payroll.pfMissingPfAccountMembershipIds = ["m-u-f"];
    payroll.pfMissingBothMembershipIds = ["m-u-admin", "m-u-viewer"];
    team.rows.push(row("u-f", "Farah K", "employee", "active"));
    seedMemberships();

    renderPayrollAt("/admin/company/payroll?tab=statutory");
    await screen.findByText("PF Deduction");
    expect(excludedCount()).toHaveTextContent("0 excluded");

    fireEvent.click(screen.getByRole("button", { name: "Manage exclusions" }));
    const dialog = screen.getByRole("dialog", { name: "Employees not covered by PF" });
    // Each locked row names exactly what is missing.
    expect(within(dialog).getByText("Missing UAN")).toBeTruthy();
    expect(within(dialog).getByText("Missing PF account number")).toBeTruthy();
    expect(within(dialog).getAllByText("Missing PF account number or UAN")).toHaveLength(2);
    const asha = within(dialog).getByLabelText(
      "Asha V does not pay PF — Missing UAN",
    ) as HTMLInputElement;
    expect(asha.disabled).toBe(true);
    expect(asha.checked).toBe(false);

    fireEvent.click(within(dialog).getByLabelText("Do not deduct PF from Bunty R"));
    fireEvent.click(within(dialog).getByRole("button", { name: "Save changes" }));

    await waitFor(() => {
      const writes = sentRequests().filter(
        (request) => request.method === "PUT" && request.url.includes("/pf-exclusion"),
      );
      expect(writes.map((request) => request.url)).toEqual([
        expect.stringContaining("/employees/u-b/"),
      ]);
    });
  });

  it("keeps the tax slabs out of the tab, and stops reading them", async () => {
    renderPayrollAt("/admin/company/payroll?tab=statutory");
    await screen.findByText("PF Deduction");
    await waitFor(() => expect(sentRequests().length).toBeGreaterThan(0));

    expect(screen.queryByText(/Income Tax Deduction/)).toBeNull();
    expect(screen.queryByText("Above the highest income limit")).toBeNull();
    expect(sentRequests().some((r) => r.url.includes("/payroll/tds-config"))).toBe(false);
  });
});
