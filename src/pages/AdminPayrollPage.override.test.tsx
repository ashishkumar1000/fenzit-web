import { describe, expect, it } from "bun:test";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { payroll, renderPayrollAt, sentTo, setUpPayrollPageTests } from "../testing/payrollPageKit";
import type { RunOverrideRowView } from "../features/admin/payrollRunApi";

setUpPayrollPageTests();

/** The lazy route + a resource-route round trip can take longer than the
 *  default 1s under a loaded suite. */
const SLOW = { timeout: 4000 };

const SAVED: RunOverrideRowView = {
  userId: "u-a",
  employeeName: "Asha V",
  employeeCode: "EMP-001",
  field: "pf_employee",
  amount: "12000.00",
  updatedAt: "2026-11-14T09:30:00.000Z",
};

/** The second saved change, so "Reset all" has more than one row to clear. */
const ALSO_SAVED: RunOverrideRowView = {
  userId: "u-b",
  employeeName: "Ravi K",
  employeeCode: "EMP-002",
  field: "tds",
  amount: "199.00",
  updatedAt: "2026-11-14T09:30:00.000Z",
};

/** Renders the deductions tab, opens the dialog and picks Asha (PF is the
 *  default amount type). */
async function pickAsha(): Promise<HTMLElement> {
  renderPayrollAt("/admin/company/payroll?tab=deductions");
  fireEvent.click(await screen.findByRole("button", { name: "Modify deductions" }, SLOW));
  const dialog = screen.getByRole("dialog") as HTMLElement;
  fireEvent.click(within(dialog).getByRole("button", { name: "Employee" }));
  fireEvent.click(screen.getByRole("option", { name: /Asha V/ }));
  return dialog;
}

describe("Payroll: the override dialog's saved-amount check", () => {
  it("checks the chosen employee and amount type, then shows what is saved", async () => {
    payroll.runOverrides = [SAVED];
    const dialog = await pickAsha();
    expect(await within(dialog).findByText(/Saved:/, {}, SLOW)).toHaveTextContent("₹12,000.00");
    const check = sentTo("/payroll/run-overrides").at(-1);
    expect(check?.method).toBe("GET");
    const query = new URL(check?.url ?? "", "http://localhost").searchParams;
    expect(query.get("month")).toBe("2026-11");
    expect(query.get("userId")).toBe("u-a");
    expect(query.get("field")).toBe("pf_employee");
  });

  it("resets the whole list at once after naming how many changes it clears", async () => {
    payroll.runOverrides = [SAVED, ALSO_SAVED];
    const dialog = await pickAsha();
    await within(dialog).findByText(/Saved:/, {}, SLOW);
    // The header counts what is changed and offers the one-click way back.
    expect(within(dialog).getByText("2 overrides")).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("button", { name: "Reset all" }));
    const confirm = screen.getByRole("dialog", {
      name: /Reset all changes for November 2026/,
    });
    expect(within(confirm).getByText(/All 2 changes for November 2026/)).toBeTruthy();
    fireEvent.click(within(confirm).getByRole("button", { name: "Yes, reset all" }));
    await waitFor(() =>
      expect(sentTo("/run-override").filter((sent) => sent.method === "DELETE")).toHaveLength(2),
    );
    // The dialog stays open, the list empties, and the outcome speaks once.
    expect(await within(dialog).findByText(/Nothing changed this month/, {}, SLOW)).toBeTruthy();
    expect(
      await screen.findByText("All changes removed for November 2026.", {}, SLOW),
    ).toBeTruthy();
  });

  it("finds one changed employee by name or employee code", async () => {
    payroll.runOverrides = [SAVED, ALSO_SAVED];
    const dialog = await pickAsha();
    const search = await within(dialog).findByLabelText(
      /Search the employees changed this month/,
      {},
      SLOW,
    );
    // The code narrows the list to that one row.
    fireEvent.change(search, { target: { value: "EMP-002" } });
    const list = within(dialog).getByRole("list");
    expect(within(list).getByRole("button", { name: /for Ravi K/ })).toBeTruthy();
    expect(within(list).queryByRole("button", { name: /for Asha V/ })).toBeNull();
    // A name works the same way, in any case.
    fireEvent.change(search, { target: { value: "asha" } });
    expect(within(list).getByRole("button", { name: /for Asha V/ })).toBeTruthy();
    // No match says so instead of an empty card.
    fireEvent.change(search, { target: { value: "zzz" } });
    expect(within(dialog).getByText(/No employee matches/)).toBeTruthy();
  });

  it("says the calculated amount is used when nothing is saved for the pair", async () => {
    payroll.runOverrides = [];
    const dialog = await pickAsha();
    expect(await within(dialog).findByText(/No change saved/, {}, SLOW)).toHaveTextContent(
      "the calculated amount is used for November 2026",
    );
    expect(within(dialog).queryByRole("button", { name: /^Reset/ })).toBeNull();
  });

  it("resets from the check line and asks the server again", async () => {
    payroll.runOverrides = [SAVED];
    const dialog = await pickAsha();
    await within(dialog).findByText(/Saved:/, {}, SLOW);
    // Two doors to the same reset: the check line and the list row below.
    const [reset] = within(dialog).getAllByRole("button", { name: /^Reset PF/ });
    fireEvent.click(reset);
    // A reset asks first, naming the pair it will clear.
    const confirm = screen.getByRole("dialog", { name: /Reset PF \(employee\) for Asha V/ });
    expect(within(confirm).getByText(/goes back to the calculated amount/)).toBeTruthy();
    fireEvent.click(within(confirm).getByRole("button", { name: "Yes, reset" }));
    await waitFor(() =>
      expect(sentTo("/run-override").some((sent) => sent.method === "DELETE")).toBe(true),
    );
    const sent = sentTo("/run-override")
      .filter((request) => request.method === "DELETE")
      .at(-1);
    expect(sent?.url).toContain("/payroll/employees/u-a/run-override");
    const query = new URL(sent?.url ?? "", "http://localhost").searchParams;
    expect(query.get("month")).toBe("2026-11");
    expect(query.get("field")).toBe("pf_employee");
    // The page revalidates, the effect checks again, and the line falls back
    // to the calculated amount.
    expect(await within(dialog).findByText(/No change saved/, {}, SLOW)).toBeTruthy();
  });
});
