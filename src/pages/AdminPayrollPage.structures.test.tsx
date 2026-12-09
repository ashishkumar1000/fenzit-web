import { describe, expect, it } from "bun:test";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { sentRequests } from "../testing/fetchMock";
import {
  BASIC_ID,
  HRA_ID,
  OLD_ID,
  lastSent,
  payroll,
  renderPayrollAt,
  setUpPayrollPageTests,
  structureRow,
} from "../testing/payrollPageKit";

setUpPayrollPageTests();

/** Picks a component from the add list — the same house picker as the rest. */
function addComponent(name: RegExp): void {
  fireEvent.click(screen.getByRole("button", { name: /Add a component/ }));
  fireEvent.click(screen.getByRole("option", { name }));
}

describe("Payroll: the structures tab", () => {
  it("renders the picker-only state on the bare tab", async () => {
    renderPayrollAt("/admin/company/payroll?tab=structures");
    await screen.findByText(/Please select an employee to see their salary details/);
    expect(sentCount("/salary-structures")).toBe(0);
  });

  it("lists an employee's revisions with names and computed money", async () => {
    payroll.structures["u-a"] = [
      structureRow("2026-09-01", [
        {
          componentId: BASIC_ID,
          componentName: "Basic salary",
          amount: "20000.00",
          computedAmount: "20000.00",
        },
        {
          componentId: HRA_ID,
          componentName: "House rent allowance",
          formula: {
            kind: "percent-of",
            percent: 40,
            of: { kind: "component", componentId: BASIC_ID },
          },
          computedAmount: "8000.00",
        },
      ]),
    ];
    renderPayrollAt("/admin/company/payroll?tab=structures&employee=u-a");
    await screen.findByText(/Starts From/);
    // The amount appears once: the middle column names the method, not the money.
    expect(screen.getAllByText("₹20,000.00").length).toBe(1);
    expect(screen.getByText("Fixed amount")).toBeTruthy();
    expect(screen.getByText("40% of Basic salary")).toBeTruthy();
    expect(screen.getAllByText("₹8,000.00").length).toBe(1);
  });

  it("saves an amount line as the exact wire body", async () => {
    renderPayrollAt("/admin/company/payroll?tab=structures&employee=u-a");
    await screen.findByText("Add Salary Structure");
    fireEvent.click(screen.getByRole("button", { name: "Add Salary Structure" }));
    fireEvent.change(screen.getByLabelText("Start Date"), { target: { value: "2026-12-01" } });
    addComponent(/^Basic salary$/);
    fireEvent.change(screen.getByPlaceholderText("20000.00"), { target: { value: "20000" } });
    fireEvent.click(screen.getByRole("button", { name: "Save Salary Structure" }));
    await screen.findByText("Salary Structure Saved");
    const sent = lastSent("/members/u-a/salary-structures", "PUT");
    expect(sent.body).toEqual({
      effectiveFrom: "2026-12-01",
      lines: [{ componentId: BASIC_ID, amount: "20000.00" }],
    });
  });

  it("builds the two formula shapes the BE evaluates", async () => {
    renderPayrollAt("/admin/company/payroll?tab=structures&employee=u-a");
    await screen.findByText("Add Salary Structure");
    fireEvent.click(screen.getByRole("button", { name: "Add Salary Structure" }));
    addComponent(/^Basic salary$/);
    fireEvent.change(screen.getByPlaceholderText("20000.00"), { target: { value: "20000.00" } });
    addComponent(/^House rent allowance$/);
    const dialogLine = screen.getByText("House rent allowance").closest("div")!;
    fireEvent.click(within(dialogLine).getByLabelText("Percentage"));
    fireEvent.change(within(dialogLine).getByLabelText("House rent allowance percentage"), {
      target: { value: "40" },
    });
    fireEvent.change(
      within(dialogLine).getByLabelText("Percent of component for House rent allowance"),
      {
        target: { value: BASIC_ID },
      },
    );
    fireEvent.change(within(dialogLine).getByLabelText("Adjustment for House rent allowance"), {
      target: { value: "+" },
    });
    fireEvent.change(within(dialogLine).getByLabelText("House rent allowance extra amount"), {
      target: { value: "1000" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save Salary Structure" }));
    await screen.findByText("Salary Structure Saved");
    const sent = lastSent("/members/u-a/salary-structures", "PUT");
    expect(sent.body).toEqual({
      effectiveFrom: expect.any(String),
      lines: [
        { componentId: BASIC_ID, amount: "20000.00" },
        {
          componentId: HRA_ID,
          formula: {
            kind: "binary",
            op: "+",
            left: {
              kind: "percent-of",
              percent: 40,
              of: { kind: "component", componentId: BASIC_ID },
            },
            right: { kind: "const", value: 1000 },
          },
        },
      ],
    });
  });

  it("shows the BE's cycle refusal verbatim", async () => {
    payroll.refusals = {
      "PUT /salary-structures": {
        status: 422,
        body: {
          error_code: "VALIDATION_ERROR",
          message:
            "This formula circles back on itself: Basic salary → House rent allowance → Basic salary.",
        },
      },
    };
    renderPayrollAt("/admin/company/payroll?tab=structures&employee=u-a");
    await screen.findByText("Add Salary Structure");
    fireEvent.click(screen.getByRole("button", { name: "Add Salary Structure" }));
    addComponent(/^Basic salary$/);
    fireEvent.change(screen.getByPlaceholderText("20000.00"), { target: { value: "20000.00" } });
    fireEvent.click(screen.getByRole("button", { name: "Save Salary Structure" }));
    await screen.findByText(/circles back on itself/);
    expect(screen.getByRole("alert")).toBeTruthy();
  });

  it("pins a line whose component is inactive — the save carries it and the BE refuses with its own copy", async () => {
    payroll.structures["u-a"] = [
      structureRow("2026-09-01", [
        {
          componentId: OLD_ID,
          componentName: "Old allowance",
          amount: "500.00",
          computedAmount: "500.00",
        },
      ]),
    ];
    renderPayrollAt("/admin/company/payroll?tab=structures&employee=u-a");
    await screen.findByRole("button", { name: "Edit" });
    fireEvent.click(screen.getByRole("button", { name: "Edit" }));
    await screen.findByText(/This salary component is turned off/);
    fireEvent.click(screen.getByRole("button", { name: "Save Salary Structure" }));
    await waitFor(() => {
      const sent = lastSent("/members/u-a/salary-structures", "PUT");
      expect(sent.body).toEqual({
        effectiveFrom: "2026-09-01",
        lines: [{ componentId: OLD_ID, amount: "500.00" }],
      });
    });
  });

  it("deletes a line from an icon, drops it from the save, and hands focus to the next row", async () => {
    renderPayrollAt("/admin/company/payroll?tab=structures&employee=u-a");
    await screen.findByText("Add Salary Structure");
    fireEvent.click(screen.getByRole("button", { name: "Add Salary Structure" }));
    fireEvent.change(screen.getByLabelText("Start Date"), { target: { value: "2026-12-01" } });
    addComponent(/^Basic salary$/);
    addComponent(/^House rent allowance$/);
    fireEvent.change(screen.getByLabelText("Basic salary amount"), {
      target: { value: "20000" },
    });
    fireEvent.change(screen.getByLabelText("House rent allowance amount"), {
      target: { value: "8000" },
    });

    const deleteBasic = screen.getByRole("button", { name: "Remove Basic salary" });
    // A drawing, not a word: the accessible name carries the action, so the
    // row's data stays the only text on the line.
    expect(deleteBasic.textContent).toBe("");
    expect(deleteBasic.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");

    fireEvent.click(deleteBasic);

    expect(screen.queryByLabelText("Basic salary amount")).toBeNull();
    // The clicked control unmounts; focus lands on the row that took its place.
    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: "Remove House rent allowance" }),
    );
    // A new focus target does not say what happened, so the polite line does.
    expect(screen.getByText("Basic salary removed. 1 left.")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Save Salary Structure" }));
    await waitFor(() => {
      const sent = lastSent("/members/u-a/salary-structures", "PUT");
      expect(sent.body).toEqual({
        effectiveFrom: "2026-12-01",
        lines: [{ componentId: HRA_ID, amount: "8000.00" }],
      });
    });
  });

  it("deleting the last line keeps focus in the list and says the structure is empty", async () => {
    renderPayrollAt("/admin/company/payroll?tab=structures&employee=u-a");
    await screen.findByText("Add Salary Structure");
    fireEvent.click(screen.getByRole("button", { name: "Add Salary Structure" }));
    addComponent(/^Basic salary$/);

    fireEvent.click(screen.getByRole("button", { name: "Remove Basic salary" }));

    expect(document.activeElement).toBe(screen.getByRole("group", { name: "Salary components" }));
    expect(
      screen.getByText("Basic salary removed. This structure has no components now."),
    ).toBeInTheDocument();
    // The save is blocked again, and says why in the same place as before.
    expect(
      screen.getByText("Add at least one salary component before saving."),
    ).toBeInTheDocument();
  });

  it("lets the save through when Basic is missing — the BE is the judge", async () => {
    renderPayrollAt("/admin/company/payroll?tab=structures&employee=u-a");
    await screen.findByText("Add Salary Structure");
    fireEvent.click(screen.getByRole("button", { name: "Add Salary Structure" }));
    addComponent(/^House rent allowance$/);
    fireEvent.change(screen.getByPlaceholderText("20000.00"), { target: { value: "8000.00" } });
    fireEvent.click(screen.getByRole("button", { name: "Save Salary Structure" }));
    await waitFor(() => {
      expect(sentCount("/salary-structures", "PUT")).toBe(1);
    });
  });
});

function sentCount(pathSuffix: string, method?: string): number {
  return sentRequests().filter(
    (r) => r.url.includes(pathSuffix) && (method !== undefined ? r.method === method : true),
  ).length;
}
