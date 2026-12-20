import { describe, expect, it } from "bun:test";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import {
  lastSent,
  payroll,
  renderPayrollAt,
  setUpPayrollPageTests,
} from "../testing/payrollPageKit";

setUpPayrollPageTests();

/** The Deductions tab opens on its government section; the heads live under
 *  the Your Own Deductions card. */
async function openYourOwn(): Promise<void> {
  fireEvent.click(
    await screen.findByRole("button", {
      name: /^Your Own Deductions/,
    }),
  );
}

describe("Payroll: deduction heads", () => {
  it("keeps the deductions tab outline descending: h1 Salary, h2 cards, nested h3s", async () => {
    renderPayrollAt("/admin/company/payroll?tab=deductions");
    await screen.findByText("PF Deduction");
    // The role pill is outside the h1, so its accessible name is only Salary.
    const h1 = screen.getByRole("heading", { level: 1, name: "Salary" });
    expect(h1.textContent).toBe("Salary");
    expect(screen.getByRole("heading", { level: 2, name: "PF Deduction" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: "ESI Deduction" })).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 2, name: "Change a government deduction" }),
    ).toBeInTheDocument();
    const levels = screen.getAllByRole("heading").map((h) => Number(h.tagName.slice(1)));
    for (let i = 1; i < levels.length; i++) {
      expect(levels[i] - levels[i - 1]).toBeLessThanOrEqual(1);
    }
  });

  it("disables statutory switches when the salary-month status fails to load", async () => {
    payroll.refusals = {
      "GET /payroll/months/current": {
        status: 500,
        body: { error_code: "INTERNAL_ERROR", message: "boom" },
      },
    };
    renderPayrollAt("/admin/company/payroll?tab=deductions");
    await screen.findByText("PF Deduction");
    expect(
      screen.getByLabelText("Deduct PF from employees who have a PF account number and a UAN"),
    ).toBeDisabled();
    expect(
      screen.getByLabelText("Deduct ESI from employees who have an ESI number and are covered"),
    ).toBeDisabled();
    expect(screen.getByText(/could not check the current salary month.*PF settings/)).toBeTruthy();
  });

  it("renders flat and percent rows with their basis", async () => {
    payroll.heads = [
      {
        id: "h-pt",
        name: "Professional tax",
        kind: "flat",
        amount: "200.00",
        basis: null,
        effectiveFrom: "2026-04-01",
        active: true,
        updatedAt: "2026-01-01T00:00:00Z",
      },
      {
        id: "h-ins",
        name: "Group insurance",
        kind: "percent",
        amount: "2.00",
        basis: "gross",
        effectiveFrom: "2026-04-01",
        active: true,
        updatedAt: "2026-01-01T00:00:00Z",
      },
    ];
    renderPayrollAt("/admin/company/payroll?tab=deductions");
    await openYourOwn();
    await screen.findByText("Professional tax");
    expect(screen.getByText("Percentage of Total Salary")).toBeTruthy();
    expect(screen.getByText("2%")).toBeTruthy();
    expect(screen.getByText("₹200.00")).toBeTruthy();
  });

  it("saves a flat head without a basis", async () => {
    renderPayrollAt("/admin/company/payroll?tab=deductions");
    await openYourOwn();
    await screen.findByRole("button", { name: "Add deduction" });
    fireEvent.click(screen.getByRole("button", { name: "Add deduction" }));
    fireEvent.change(screen.getByLabelText("Deduction name"), {
      target: { value: "Professional tax" },
    });
    fireEvent.change(screen.getByLabelText("Amount per month"), { target: { value: "200" } });
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Save" }));
    await screen.findByText(/will be deducted from/);
    const sent = lastSent("/payroll/deduction-heads", "POST");
    expect(sent.body).toEqual({
      name: "Professional tax",
      kind: "flat",
      amount: "200.00",
      effectiveFrom: expect.any(String),
    });
    expect((sent.body as Record<string, unknown>).basis).toBeUndefined();
  });

  it("saves a percent head with its basis", async () => {
    renderPayrollAt("/admin/company/payroll?tab=deductions");
    await openYourOwn();
    await screen.findByRole("button", { name: "Add deduction" });
    fireEvent.click(screen.getByRole("button", { name: "Add deduction" }));
    fireEvent.change(screen.getByLabelText("Deduction name"), {
      target: { value: "Group insurance" },
    });
    fireEvent.change(screen.getByLabelText("Deduction type"), { target: { value: "percent" } });
    fireEvent.change(screen.getByLabelText("Percentage"), { target: { value: "2" } });
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Save" }));
    await screen.findByText(/will be deducted from/);
    const sent = lastSent("/payroll/deduction-heads", "POST");
    expect(sent.body).toEqual({
      name: "Group insurance",
      kind: "percent",
      amount: "2.00",
      basis: "gross",
      effectiveFrom: expect.any(String),
    });
  });

  it("shows the BE's refusal verbatim on a bad percent", async () => {
    payroll.refusals = {
      "POST /payroll/deduction-heads": {
        status: 422,
        body: {
          error_code: "VALIDATION_ERROR",
          message: "A percentage is between 0 and 100 — 150 is outside the range.",
        },
      },
    };
    renderPayrollAt("/admin/company/payroll?tab=deductions");
    await openYourOwn();
    await screen.findByRole("button", { name: "Add deduction" });
    fireEvent.click(screen.getByRole("button", { name: "Add deduction" }));
    fireEvent.change(screen.getByLabelText("Deduction name"), { target: { value: "Big cut" } });
    fireEvent.change(screen.getByLabelText("Amount per month"), { target: { value: "150" } });
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Save" }));
    await screen.findByText(/outside the range/);
  });

  it("edits an active head's figure and keeps its name and date", async () => {
    payroll.heads = [
      {
        id: "h-pt",
        name: "Professional tax",
        kind: "flat",
        amount: "200.00",
        basis: null,
        effectiveFrom: "2026-04-01",
        active: true,
        updatedAt: "2026-01-01T00:00:00Z",
      },
    ];
    renderPayrollAt("/admin/company/payroll?tab=deductions");
    await openYourOwn();
    fireEvent.click(await screen.findByRole("button", { name: /^Edit Professional tax from/ }));
    const dialog = await screen.findByRole("dialog");
    // Name and start date read as fixed values, not as fields.
    expect(within(dialog).getByText("Professional tax")).toBeTruthy();
    expect(within(dialog).getByText("1 Apr 2026")).toBeTruthy();
    expect(within(dialog).queryByLabelText("Deduction name")).toBeNull();
    fireEvent.change(within(dialog).getByLabelText("Amount per month"), {
      target: { value: "250" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save Changes" }));
    await screen.findByText(/has been updated/);
    const sent = lastSent("/deduction-heads/h-pt", "PUT");
    expect(sent.body).toEqual({ kind: "flat", amount: "250.00" });
  });

  it("edits a percentage head's basis alongside its figure", async () => {
    payroll.heads = [
      {
        id: "h-ins",
        name: "Group insurance",
        kind: "percent",
        amount: "2.00",
        basis: "gross",
        effectiveFrom: "2026-04-01",
        active: true,
        updatedAt: "2026-01-01T00:00:00Z",
      },
    ];
    renderPayrollAt("/admin/company/payroll?tab=deductions");
    await openYourOwn();
    fireEvent.click(await screen.findByRole("button", { name: /^Edit Group insurance from/ }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText("Percentage"), { target: { value: "3" } });
    fireEvent.change(within(dialog).getByLabelText("Calculate Percentage On"), {
      target: { value: "basic" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save Changes" }));
    await screen.findByText(/has been updated/);
    expect(lastSent("/deduction-heads/h-ins", "PUT").body).toEqual({
      kind: "percent",
      amount: "3.00",
      basis: "basic",
    });
  });

  it("shows an edit refusal verbatim in the dialog", async () => {
    payroll.heads = [
      {
        id: "h-pt",
        name: "Professional tax",
        kind: "flat",
        amount: "200.00",
        basis: null,
        effectiveFrom: "2026-04-01",
        active: true,
        updatedAt: "2026-01-01T00:00:00Z",
      },
    ];
    payroll.refusals = {
      "PUT /payroll/deduction-heads/h-pt": {
        status: 422,
        body: {
          error_code: "VALIDATION_ERROR",
          message: "a flat head amount must be more than zero",
        },
      },
    };
    renderPayrollAt("/admin/company/payroll?tab=deductions");
    await openYourOwn();
    fireEvent.click(await screen.findByRole("button", { name: /^Edit Professional tax from/ }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText("Amount per month"), {
      target: { value: "1" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save Changes" }));
    await screen.findByText(/more than zero/);
  });

  it("resumes a stopped head through its own route", async () => {
    payroll.heads = [
      {
        id: "h-pt",
        name: "Professional tax",
        kind: "flat",
        amount: "200.00",
        basis: null,
        effectiveFrom: "2026-04-01",
        active: false,
        updatedAt: "2026-01-01T00:00:00Z",
      },
    ];
    renderPayrollAt("/admin/company/payroll?tab=deductions");
    await openYourOwn();
    fireEvent.click(await screen.findByRole("button", { name: /^Resume Professional tax from/ }));
    await waitFor(() => {
      lastSent("/deduction-heads/h-pt/resume", "PUT");
    });
  });

  it("stops a head only with the confirm checkbox, keeping the row", async () => {
    payroll.heads = [
      {
        id: "h-pt",
        name: "Professional tax",
        kind: "flat",
        amount: "200.00",
        basis: null,
        effectiveFrom: "2026-04-01",
        active: true,
        updatedAt: "2026-01-01T00:00:00Z",
      },
    ];
    renderPayrollAt("/admin/company/payroll?tab=deductions");
    await openYourOwn();
    fireEvent.click(await screen.findByRole("button", { name: /^Stop Professional tax from/ }));
    const dialog = screen.getByRole("dialog");
    const stopButton = within(dialog).getByRole("button", {
      name: "Stop deduction",
    }) as HTMLButtonElement;
    expect(stopButton.disabled).toBe(true);
    fireEvent.click(within(dialog).getByLabelText(/I understand/));
    expect(stopButton.disabled).toBe(false);
    fireEvent.click(stopButton);
    await waitFor(() => {
      const sent = lastSent("/deduction-heads/h-pt/deactivate", "PUT");
      expect(sent.body).toEqual({ confirm: true });
    });
  });

  it("deletes a head only with the confirm checkbox", async () => {
    payroll.heads = [
      {
        id: "h-pt",
        name: "Professional tax",
        kind: "flat",
        amount: "200.00",
        basis: null,
        effectiveFrom: "2026-04-01",
        active: true,
        updatedAt: "2026-01-01T00:00:00Z",
      },
    ];
    renderPayrollAt("/admin/company/payroll?tab=deductions");
    await openYourOwn();
    fireEvent.click(await screen.findByRole("button", { name: /^Delete Professional tax from/ }));
    const dialog = screen.getByRole("dialog");
    const deleteButton = within(dialog).getByRole("button", {
      name: "Delete deduction",
    }) as HTMLButtonElement;
    expect(deleteButton.disabled).toBe(true);
    fireEvent.click(within(dialog).getByLabelText(/I understand/));
    expect(deleteButton.disabled).toBe(false);
    fireEvent.click(deleteButton);
    await waitFor(() => {
      lastSent("/deduction-heads/h-pt", "DELETE");
    });
  });

  it("does not promise an older rule when that revision is stopped", async () => {
    payroll.heads = [
      {
        id: "h-pt-sep",
        name: "Professional tax",
        kind: "flat",
        amount: "200.00",
        basis: null,
        effectiveFrom: "2026-04-01",
        active: false,
        updatedAt: "2026-01-01T00:00:00Z",
      },
      {
        id: "h-pt-nov",
        name: "Professional tax",
        kind: "flat",
        amount: "250.00",
        basis: null,
        effectiveFrom: "2026-11-01",
        active: true,
        updatedAt: "2026-01-01T00:00:00Z",
      },
    ];
    renderPayrollAt("/admin/company/payroll?tab=deductions");
    await openYourOwn();
    const rows = await screen.findAllByRole("button", { name: /^Delete Professional tax from/ });
    fireEvent.click(rows[1]);
    expect(screen.queryByText(/older rule/)).toBeNull();
    expect(screen.getByText(/No rule with this name will apply/)).toBeTruthy();
  });

  it("warns when deleting a revision lets an older rule with the same name apply again", async () => {
    payroll.heads = [
      {
        id: "h-pt-sep",
        name: "Professional tax",
        kind: "flat",
        amount: "200.00",
        basis: null,
        effectiveFrom: "2026-04-01",
        active: true,
        updatedAt: "2026-01-01T00:00:00Z",
      },
      {
        id: "h-pt-nov",
        name: "Professional tax",
        kind: "flat",
        amount: "250.00",
        basis: null,
        effectiveFrom: "2026-11-01",
        active: true,
        updatedAt: "2026-01-01T00:00:00Z",
      },
    ];
    renderPayrollAt("/admin/company/payroll?tab=deductions");
    await openYourOwn();
    const rows = await screen.findAllByRole("button", { name: /^Delete Professional tax from/ });
    fireEvent.click(rows[1]);
    expect(screen.getByText(/will use the older rule/)).toBeTruthy();
  });
});
