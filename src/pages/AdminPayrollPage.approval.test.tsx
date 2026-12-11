import { describe, expect, it } from "bun:test";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { jsonResponse, setRespond } from "../testing/fetchMock";
import {
  lastSent,
  payroll,
  payrollStandard,
  renderPayrollAt,
  runRow,
  sentTo,
  setUpPayrollPageTests,
} from "../testing/payrollPageKit";
import type { PayrollMonthStatusView } from "../features/admin/payrollViews";

setUpPayrollPageTests();

// 28-19: the owner's approval card on the Runs tab. Every state is the
// backend's `approval`; the page never decides who may approve.

type Approval = NonNullable<PayrollMonthStatusView["approval"]>;
const PENDING: Approval = {
  state: "pending",
  approvedAt: null,
  approvedByName: null,
  canApprove: true,
};
const APPROVED: Approval = {
  state: "approved",
  approvedAt: "2026-12-04T14:09:00.000Z",
  approvedByName: "Ravi Kumar",
  canApprove: false,
};

function seed(approval: Approval | undefined, extra: Partial<PayrollMonthStatusView> = {}) {
  payroll.runs.history = [runRow({ month: "2026-11" })];
  payroll.monthStatus = { ...payroll.monthStatus, approval, ...extra };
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

const approveButton = () =>
  screen.queryByRole("button", { name: "Approve salary for November 2026" });

describe("Payroll: the owner approval card", () => {
  it("the owner sees Approve This Run for a pending run", async () => {
    seed(PENDING);
    renderPayrollAt("/admin/company/payroll?tab=runs");
    expect(
      await screen.findByRole("button", { name: "Approve salary for November 2026" }),
    ).toBeTruthy();
    expect(screen.getByText(/Owner approval/)).toBeTruthy();
  });

  it("a non-owner admin is told who it waits for and never gets the button", async () => {
    asNonOwner();
    seed({ ...PENDING, canApprove: false });
    renderPayrollAt("/admin/company/payroll?tab=runs");
    expect(await screen.findByText(/Waiting for Ravi Kumar to approve/)).toBeTruthy();
    expect(approveButton()).toBeNull();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("the button follows the backend's canApprove, not the web's guess about the role", async () => {
    // The web never decides who may approve: it shows what canApprove says,
    // and the backend refuses a non-owner whatever the page shows.
    asNonOwner();
    seed(PENDING);
    renderPayrollAt("/admin/company/payroll?tab=runs");
    expect(
      await screen.findByRole("button", { name: "Approve salary for November 2026" }),
    ).toBeTruthy();
  });

  it("says 'the company owner' when the owner has no name", async () => {
    asNonOwner();
    seed({ ...PENDING, canApprove: false }, { ownerName: null });
    renderPayrollAt("/admin/company/payroll?tab=runs");
    expect(await screen.findByText(/Waiting for the company owner to approve/)).toBeTruthy();
  });

  it("the owner who cannot approve yet reads the backend's reason verbatim", async () => {
    seed(
      { ...PENDING, canApprove: false },
      { lockBlockedReason: "1 extra payment for November 2026 is not in the last run" },
    );
    renderPayrollAt("/admin/company/payroll?tab=runs");
    expect(
      await screen.findByText("1 extra payment for November 2026 is not in the last run"),
    ).toBeTruthy();
    expect(approveButton()).toBeNull();
  });

  it("a non-owner sees who approved and when, and gets no button", async () => {
    asNonOwner();
    seed({ ...APPROVED, canApprove: false });
    renderPayrollAt("/admin/company/payroll?tab=runs");
    expect(await screen.findByText(/Approved by Ravi Kumar on /)).toBeTruthy();
    expect(approveButton()).toBeNull();
  });

  it("the owner sees the receipt for their own approval, with no button", async () => {
    // Owner decision, 2026-12-10: the approver gets the confirmation too.
    seed(APPROVED);
    renderPayrollAt("/admin/company/payroll?tab=runs");
    expect(await screen.findByText(/Approved by Ravi Kumar on /)).toBeTruthy();
    expect(approveButton()).toBeNull();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it.each([
    ["no approval field (an older backend)", undefined, {}],
    ["no completed run", { ...PENDING, state: "none" as const, canApprove: false }, {}],
    ["a locked month", PENDING, { locked: true }],
  ])("shows no card for %s", async (_label, approval, extra) => {
    seed(approval, extra);
    renderPayrollAt("/admin/company/payroll?tab=runs");
    await screen.findByText("Payslips created");
    await waitFor(() => expect(screen.queryByText(/Owner approval/)).toBeNull());
  });

  it("opens a past month read-only: no approval card", async () => {
    seed(PENDING, { month: "2026-10" });
    payroll.runs.history = [runRow({ month: "2026-10" }), runRow({ month: "2026-11" })];
    renderPayrollAt("/admin/company/payroll?tab=runs&month=2026-10");
    await waitFor(() => expect(screen.queryByText(/Owner approval/)).toBeNull());
    expect(approveButton()).toBeNull();
  });
});

describe("Payroll: approving through the confirm dialog", () => {
  it("names the month and employee count, says it is not the lock, and focuses Cancel", async () => {
    seed(PENDING);
    renderPayrollAt("/admin/company/payroll?tab=runs");
    fireEvent.click(
      await screen.findByRole("button", { name: "Approve salary for November 2026" }),
    );
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText(/Approve November 2026\?/)).toBeTruthy();
    expect(within(dialog).getByText(/for 5 employees/)).toBeTruthy();
    expect(within(dialog).getByText(/not the permanent lock/i)).toBeTruthy();
    expect(document.activeElement).toBe(within(dialog).getByRole("button", { name: "Cancel" }));
  });

  it("says 'for 1 employee' for a single employee", async () => {
    payroll.runs.history = [
      runRow({
        month: "2026-11",
        summary: { ...runRow({ month: "2026-11" }).summary!, employees: 1, payslips: 1 },
      }),
    ];
    payroll.monthStatus = { ...payroll.monthStatus, approval: PENDING };
    renderPayrollAt("/admin/company/payroll?tab=runs");
    fireEvent.click(
      await screen.findByRole("button", { name: "Approve salary for November 2026" }),
    );
    expect(within(screen.getByRole("dialog")).getByText(/for 1 employee\./)).toBeTruthy();
  });

  it("Cancel sends nothing", async () => {
    seed(PENDING);
    renderPayrollAt("/admin/company/payroll?tab=runs");
    fireEvent.click(
      await screen.findByRole("button", { name: "Approve salary for November 2026" }),
    );
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Cancel" }));
    expect(sentTo("/approve")).toHaveLength(0);
  });

  it("Confirm posts the run id once and the card then reads Approved", async () => {
    seed(PENDING);
    renderPayrollAt("/admin/company/payroll?tab=runs");
    fireEvent.click(
      await screen.findByRole("button", { name: "Approve salary for November 2026" }),
    );
    // Seed the post-approve world before the click: the revalidation finds it.
    payroll.refusals = {
      "POST /payroll/runs/run-2026-11/approve": { status: 200, body: { id: "run-2026-11" } },
    };
    payroll.monthStatus = { ...payroll.monthStatus, approval: APPROVED };
    const dialog = screen.getByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: /^Approve/ }));
    await waitFor(() => expect(lastSent("/payroll/runs/run-2026-11/approve", "POST")).toBeTruthy());
    expect(sentTo("/approve")).toHaveLength(1);
    // The owner's own approval leaves a quiet receipt behind, not a button.
    expect(await screen.findByText(/Approved by Ravi Kumar on /)).toBeTruthy();
    expect(approveButton()).toBeNull();
  });

  it("a stale run shows the backend's refusal inside the dialog, announced", async () => {
    seed(PENDING);
    renderPayrollAt("/admin/company/payroll?tab=runs");
    fireEvent.click(
      await screen.findByRole("button", { name: "Approve salary for November 2026" }),
    );
    payroll.refusals = {
      "POST /payroll/runs/run-2026-11/approve": {
        status: 409,
        body: { error_code: "PAYROLL_RUN_STALE" },
      },
    };
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: /^Approve/ }));
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toMatch(/calculated again/i);
    expect(screen.getByRole("dialog")).toBeTruthy();
  });

  it("posts one approval on a double click", async () => {
    seed(PENDING);
    renderPayrollAt("/admin/company/payroll?tab=runs");
    fireEvent.click(
      await screen.findByRole("button", { name: "Approve salary for November 2026" }),
    );
    const confirm = within(screen.getByRole("dialog")).getByRole("button", { name: /^Approve/ });
    fireEvent.click(confirm);
    fireEvent.click(confirm);
    await waitFor(() => expect(sentTo("/approve").length).toBeGreaterThan(0));
    expect(sentTo("/approve")).toHaveLength(1);
  });

  it("Escape is blocked while the approval is being sent", async () => {
    seed(PENDING);
    renderPayrollAt("/admin/company/payroll?tab=runs");
    fireEvent.click(
      await screen.findByRole("button", { name: "Approve salary for November 2026" }),
    );
    const dialog = screen.getByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: /^Approve/ }));
    const key = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
    dialog.dispatchEvent(key);
    expect(key.defaultPrevented).toBe(true);
  });

  it("Escape is left alone when nothing is being sent", async () => {
    seed(PENDING);
    renderPayrollAt("/admin/company/payroll?tab=runs");
    fireEvent.click(
      await screen.findByRole("button", { name: "Approve salary for November 2026" }),
    );
    const key = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
    screen.getByRole("dialog").dispatchEvent(key);
    expect(key.defaultPrevented).toBe(false);
  });
});
