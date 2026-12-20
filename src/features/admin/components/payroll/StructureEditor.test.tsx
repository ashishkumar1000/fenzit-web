import { describe, expect, it } from "bun:test";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { editorFrom } from "./StructureEditor";
import { describeFormula } from "./StructuresPanel";
import type { FormulaNode, SalaryStructureView } from "../../payrollViews";
import { istFirstOfMonth } from "../../format";
import {
  BASIC_ID,
  HRA_ID,
  OLD_ID,
  defaultComponents,
  lastSent,
  payroll,
  payrollComponent,
  renderPayrollAt,
  setUpPayrollPageTests,
  structureRow,
} from "../../../../testing/payrollPageKit";

// The structure editor's draft contract: stored formulas round-trip through
// the builder, a deeper stored formula stays a caption and is preserved on
// save unless replaced, an unfinished draft says exactly what is missing, a
// Basic component with a custom name says so in the picker, and the base
// picker explains an empty search differently once a base exists.

setUpPayrollPageTests();

function revision(effectiveFrom: string, line: Partial<SalaryStructureView["lines"][number]>) {
  return structureRow(effectiveFrom, [
    {
      componentId: BASIC_ID,
      componentName: "Basic salary",
      computedAmount: "20000.00",
      ...line,
    },
  ]);
}

describe("editorFrom: stored lines become editor drafts", () => {
  it("round-trips the builder's percent-of and binary formula shapes", () => {
    const library = defaultComponents();
    const revisionView: SalaryStructureView = {
      effectiveFrom: "2026-11-01",
      createdAt: "2026-01-01T00:00:00Z",
      updatedAt: "2026-01-01T00:00:00Z",
      lines: [
        {
          componentId: HRA_ID,
          componentName: "House rent allowance",
          formula: {
            kind: "percent-of",
            percent: 40.125,
            of: { kind: "component", componentId: BASIC_ID },
          },
        },
        {
          componentId: "c-other",
          componentName: "Transport",
          formula: {
            kind: "binary",
            op: "-",
            left: {
              kind: "percent-of",
              percent: 10,
              of: { kind: "component", componentId: BASIC_ID },
            },
            right: { kind: "const", value: 500.126 },
          },
        },
      ],
    };
    library.push(payrollComponent("c-other", "Transport"));

    const draft = editorFrom(revisionView, library, "u-a");

    expect(draft.employeeId).toBe("u-a");
    expect(draft.lines[0]).toMatchObject({
      componentId: HRA_ID,
      mode: "formula",
      percent: "40.13",
      ofComponentId: BASIC_ID,
      adjust: "",
    });
    expect(draft.lines[1]).toMatchObject({
      componentId: "c-other",
      mode: "formula",
      percent: "10",
      ofComponentId: BASIC_ID,
      adjust: "-",
      adjustValue: "500.13",
    });
  });

  it("pins an inactive component and keeps only its original amount/formula", () => {
    const library = defaultComponents();
    const revisionView: SalaryStructureView = {
      effectiveFrom: "2026-11-01",
      createdAt: "2026-01-01T00:00:00Z",
      updatedAt: "2026-01-01T00:00:00Z",
      lines: [
        { componentId: OLD_ID, componentName: "Old allowance", amount: "1500.00" },
        {
          componentId: "c-former",
          componentName: "Former perk",
          formula: { kind: "const", value: 9 },
        },
      ],
    };

    const draft = editorFrom(revisionView, library, "u-a");

    expect(draft.lines[0]).toMatchObject({
      componentId: OLD_ID,
      mode: "pinned",
      original: { amount: "1500.00" },
    });
    expect(draft.lines[1]).toMatchObject({
      componentId: "c-former",
      mode: "pinned",
      original: { formula: { kind: "const", value: 9 } },
    });
  });

  it("keeps a deeper stored formula as a caption on an amount line", () => {
    const library = defaultComponents();
    const deep: FormulaNode = {
      kind: "binary",
      op: "*",
      left: { kind: "component", componentId: BASIC_ID },
      right: { kind: "const", value: 2 },
    };
    const draft = editorFrom(
      {
        effectiveFrom: "2026-11-01",
        createdAt: "2026-01-01T00:00:00Z",
        updatedAt: "2026-01-01T00:00:00Z",
        lines: [{ componentId: HRA_ID, componentName: "House rent allowance", formula: deep }],
      },
      library,
      "u-a",
    );

    expect(draft.lines[0]).toMatchObject({
      componentId: HRA_ID,
      mode: "amount",
      amount: "",
      storedFormula: deep,
    });
  });

  it("reads a component-only or const line as a plain amount draft", () => {
    const library = defaultComponents();
    const draft = editorFrom(
      {
        effectiveFrom: "2026-11-01",
        createdAt: "2026-01-01T00:00:00Z",
        updatedAt: "2026-01-01T00:00:00Z",
        lines: [
          { componentId: HRA_ID, componentName: "House rent allowance", amount: "5000.00" },
          { componentId: BASIC_ID, componentName: "Basic salary" },
        ],
      },
      library,
      "u-a",
    );

    expect(draft.lines[0]).toMatchObject({ mode: "amount", amount: "5000.00" });
    expect(draft.lines[1]).toMatchObject({ mode: "amount", amount: "" });
    expect(draft.lines[1]?.storedFormula).toBeUndefined();
  });
});

describe("describeFormula: deeper ASTs and unknown nodes", () => {
  it("renders a binary expression with its nested percent-of and const", () => {
    const names = new Map([[BASIC_ID, "Basic salary"]]);
    const node: FormulaNode = {
      kind: "binary",
      op: "+",
      left: {
        kind: "percent-of",
        percent: 40,
        of: { kind: "component", componentId: BASIC_ID },
      },
      right: { kind: "const", value: 1000 },
    };

    expect(describeFormula(node, names)).toBe("40% of Basic salary + ₹1,000.00");
  });

  it("degrades an unknown node kind to a dash", () => {
    const unknown = { kind: "mystery" } as unknown as FormulaNode;
    expect(describeFormula(unknown, new Map())).toBe("—");
  });
});

describe("Structure editor: draft guidance and save contract", () => {
  it("names a missing start date as the save blocker", async () => {
    renderPayrollAt("/admin/company/payroll?tab=structures&employee=u-a");
    await screen.findByText("Add Salary Structure");
    fireEvent.click(screen.getByRole("button", { name: "Add Salary Structure" }));
    fireEvent.click(screen.getByRole("button", { name: /Add a component/ }));
    fireEvent.click(screen.getByRole("option", { name: "Basic salary" }));
    fireEvent.change(screen.getByPlaceholderText("20000.00"), { target: { value: "20000" } });
    fireEvent.change(screen.getByLabelText("Start Date"), { target: { value: "" } });

    expect(screen.getByText("Pick a start date before saving.")).toBeTruthy();
    expect(
      (screen.getByRole("button", { name: "Save Salary Structure" }) as HTMLButtonElement).disabled,
    ).toBe(true);
  });

  it("shows a stored deeper formula as a caption and keeps it on a blank-amount save", async () => {
    const deep: FormulaNode = {
      kind: "binary",
      op: "*",
      left: { kind: "component", componentId: BASIC_ID },
      right: { kind: "const", value: 2 },
    };
    payroll.structures["u-a"] = [revision("2026-09-01", { formula: deep, amount: null })];
    renderPayrollAt("/admin/company/payroll?tab=structures&employee=u-a");
    await screen.findByText("Salary revisions");
    fireEvent.click(screen.getByRole("button", { name: "Edit" }));

    const caption = await screen.findByText(/This component already has a saved calculation/);
    expect(caption.textContent).toContain("Basic salary * ₹2.00");
    fireEvent.change(screen.getByLabelText("Start Date"), { target: { value: "2026-11-01" } });
    fireEvent.click(screen.getByRole("button", { name: "Save Salary Structure" }));
    await screen.findByText("Salary Structure Saved");

    expect(lastSent("/members/u-a/salary-structures", "PUT").body).toEqual({
      effectiveFrom: "2026-11-01",
      lines: [{ componentId: BASIC_ID, formula: deep }],
    });
  });

  it("renders an amount field for a stored deep formula and replaces it when entered", async () => {
    const deep: FormulaNode = {
      kind: "binary",
      op: "*",
      left: { kind: "component", componentId: BASIC_ID },
      right: { kind: "const", value: 2 },
    };
    payroll.structures["u-a"] = [revision("2026-09-01", { formula: deep, amount: null })];
    renderPayrollAt("/admin/company/payroll?tab=structures&employee=u-a");
    await screen.findByText("Salary revisions");
    fireEvent.click(screen.getByRole("button", { name: "Edit" }));

    const amountField = await screen.findByLabelText("Basic salary amount");
    fireEvent.change(amountField, { target: { value: "25000" } });
    fireEvent.click(screen.getByRole("button", { name: "Save Salary Structure" }));
    await screen.findByText("Salary Structure Saved");
    expect(lastSent("/members/u-a/salary-structures", "PUT").body).toEqual({
      effectiveFrom: "2026-09-01",
      lines: [{ componentId: BASIC_ID, amount: "25000.00" }],
    });
  });

  it("blocks Save when a stored-formula line carries a non-empty invalid amount", async () => {
    const deep: FormulaNode = {
      kind: "binary",
      op: "*",
      left: { kind: "component", componentId: BASIC_ID },
      right: { kind: "const", value: 2 },
    };
    payroll.structures["u-a"] = [revision("2026-09-01", { formula: deep, amount: null })];
    renderPayrollAt("/admin/company/payroll?tab=structures&employee=u-a");
    await screen.findByText("Salary revisions");
    fireEvent.click(screen.getByRole("button", { name: "Edit" }));
    const amountField = await screen.findByLabelText("Basic salary amount");
    fireEvent.change(amountField, { target: { value: "abc" } });
    expect(
      (screen.getByRole("button", { name: "Save Salary Structure" }) as HTMLButtonElement).disabled,
    ).toBe(true);
    expect(screen.getByText(/Enter an amount for Basic salary before saving/)).toBeTruthy();
  });

  it("marks a Basic-flagged component whose name does not say so", async () => {
    payroll.components = [payrollComponent("c-base", "Base pay", true)];
    renderPayrollAt("/admin/company/payroll?tab=structures&employee=u-a");
    await screen.findByText("Add Salary Structure");
    fireEvent.click(screen.getByRole("button", { name: "Add Salary Structure" }));
    fireEvent.click(screen.getByRole("button", { name: /Add a component/ }));

    expect(screen.getByRole("option", { name: "Base pay (Basic Salary)" })).toBeTruthy();
  });

  it("tells an empty base search apart once another component exists", async () => {
    renderPayrollAt("/admin/company/payroll?tab=structures&employee=u-a");
    await screen.findByText("Add Salary Structure");
    fireEvent.click(screen.getByRole("button", { name: "Add Salary Structure" }));
    fireEvent.click(screen.getByRole("button", { name: /Add a component/ }));
    fireEvent.click(screen.getByRole("option", { name: "Basic salary" }));
    fireEvent.change(screen.getByPlaceholderText("20000.00"), { target: { value: "20000" } });
    fireEvent.click(screen.getByRole("button", { name: /Add a component/ }));
    fireEvent.click(screen.getByRole("option", { name: "House rent allowance" }));
    const row = screen.getByText("House rent allowance").closest("div")!;
    fireEvent.click(within(row).getByLabelText("Percentage"));
    fireEvent.click(within(row).getByLabelText("Percent of component for House rent allowance"));
    fireEvent.change(screen.getByRole("combobox", { name: "Search components…" }), {
      target: { value: "zzz" },
    });

    expect(screen.getByText("No matching component.")).toBeTruthy();
  });

  it("switches employee from the picker without opening an editor", async () => {
    const router = renderPayrollAt("/admin/company/payroll?tab=structures&employee=u-a");
    await screen.findByText("Add Salary Structure");
    fireEvent.click(screen.getByRole("button", { name: /Asha V/ }));
    fireEvent.click(await screen.findByRole("option", { name: /Bunty R/ }));

    await waitFor(() => expect(router.state.location.search).toContain("employee=u-b"));
    expect(screen.getByText(/No salary structure has been added/)).toBeTruthy();
  });

  it("starts Add revision after a mid-month latest revision without replacing it", async () => {
    const latest = `${istFirstOfMonth(0).slice(0, 7)}-15`;
    payroll.structures["u-a"] = [revision(latest, { amount: "20000.00" })];
    renderPayrollAt("/admin/company/payroll?tab=structures&employee=u-a");
    await screen.findByText("Salary revisions");
    fireEvent.click(screen.getByRole("button", { name: "Add revision" }));
    const start = screen.getByLabelText("Start Date") as HTMLInputElement;
    expect(start.value).toBe(istFirstOfMonth(2));
  });
});

describe("Structure editor: preview with a dead session", () => {
  it("reports that the gross could not be worked out when the session is gone", async () => {
    renderPayrollAt("/admin/company/payroll?tab=structures&employee=u-a");
    await screen.findByText("Add Salary Structure");
    fireEvent.click(screen.getByRole("button", { name: "Add Salary Structure" }));
    fireEvent.click(screen.getByRole("button", { name: /Add a component/ }));
    fireEvent.click(screen.getByRole("option", { name: "Basic salary" }));
    fireEvent.change(screen.getByPlaceholderText("20000.00"), { target: { value: "20000" } });
    window.localStorage.clear();

    expect(
      await screen.findByText(
        "We could not work out the monthly gross yet.",
        {},
        { timeout: 1500 },
      ),
    ).toBeTruthy();
  });
});
