import { afterEach, describe, expect, it } from "bun:test";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { Link, useLocation } from "react-router";
import { StructuresPanel } from "./StructuresPanel";
import { BASIC_ID, defaultComponents, structureRow } from "../../../../testing/payrollPageKit";
import { member, renderRouted, resetFake } from "../../../../testing/extrasKit";
import { istFirstOfMonth } from "../../format";
import type { PayrollSettingsView } from "../../payrollViews";

afterEach(resetFake);

const settings = {
  ok: true as const,
  data: {
    divisorConvention: "fixed-26",
    firstSalaryMonth: "2026-10",
    updatedAt: null,
  } satisfies PayrollSettingsView,
};

const ASHA = member("u-1", "Asha V");
const BUNTY = member("u-2", "Bunty R");
const QUESTION = "Discard unsaved changes?";

type PanelProps = Parameters<typeof StructuresPanel>[0];

const revision = (effectiveFrom: string, amount = "30000.00") =>
  structureRow(effectiveFrom, [
    { componentId: BASIC_ID, componentName: "Basic salary", amount, computedAmount: amount },
  ]);

/** The panel with the tab strip the real page draws beside it, and a line that
 *  says which address is showing — the tab is a link, not an aria tab. */
function Harness({ employee, structures }: Pick<PanelProps, "employee" | "structures">) {
  const location = useLocation();
  return (
    <div>
      <Link to="/admin/company/payroll?tab=runs">Runs</Link>
      <p>{`Address: ${location.pathname}${location.search}`}</p>
      <StructuresPanel
        members={{ ok: true, data: [ASHA, BUNTY] }}
        employee={employee}
        structures={structures}
        components={{ ok: true, data: defaultComponents() }}
        settings={settings}
      />
    </div>
  );
}

function renderPanel(structures: PanelProps["structures"] = { ok: true, data: [] }): void {
  renderRouted(<Harness employee={ASHA} structures={structures} />);
}

/** A draft with one typed amount, opened from the setup state. */
function typeAnAmount(): void {
  fireEvent.click(screen.getByRole("button", { name: "Add Salary Structure" }));
  fireEvent.click(screen.getByRole("button", { name: /Add a component/ }));
  fireEvent.click(screen.getByRole("option", { name: "Basic salary" }));
  fireEvent.change(screen.getByPlaceholderText("20000.00"), { target: { value: "32000" } });
}

const address = (expected: string | RegExp) =>
  screen.getByText(expected instanceof RegExp ? expected : `Address: ${expected}`);

describe("Structure editor: a draft the owner has typed", () => {
  it("stops a tab change dead, and Keep editing returns to the typed amounts", () => {
    renderPanel();
    typeAnAmount();

    fireEvent.click(screen.getByRole("link", { name: "Runs" }));

    expect(screen.getByRole("heading", { name: QUESTION })).toBeInTheDocument();
    // Still on the structures tab, with every typed figure intact.
    address("/admin/company/payroll");
    expect(screen.getByDisplayValue("32000")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Keep editing" }));
    expect(screen.queryByRole("heading", { name: QUESTION })).toBeNull();
    address("/admin/company/payroll");
    expect(screen.getByDisplayValue("32000")).toBeInTheDocument();
    expect(screen.getByLabelText("Start Date")).toBeInTheDocument();

    // The guard still stands after an answer: a second try asks again.
    fireEvent.click(screen.getByRole("link", { name: "Runs" }));
    expect(screen.getByRole("heading", { name: QUESTION })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Keep editing" }));
    address("/admin/company/payroll");
    expect(screen.getByDisplayValue("32000")).toBeInTheDocument();
  });

  it("asks the browser before a reload, and stops asking once the draft is clean", () => {
    renderPanel();
    const clean = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(clean);
    expect(clean.defaultPrevented).toBe(false);

    typeAnAmount();
    const dirty = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(dirty);
    expect(dirty.defaultPrevented).toBe(true);
  });

  it("Discard loses the draft on purpose and then moves", async () => {
    renderPanel();
    typeAnAmount();

    fireEvent.click(screen.getByRole("link", { name: "Runs" }));
    fireEvent.click(screen.getByRole("button", { name: "Discard" }));

    await waitFor(() =>
      expect(screen.getByText("Address: /admin/company/payroll?tab=runs")).toBeInTheDocument(),
    );
    // The editor closed with it: the amount is gone, not merely hidden.
    expect(screen.queryByDisplayValue("32000")).toBeNull();
    expect(screen.queryByLabelText("Start Date")).toBeNull();
    expect(screen.getByRole("button", { name: "Add Salary Structure" })).toBeInTheDocument();
  });

  it("asks before the employee picker throws the draft away", async () => {
    renderPanel();
    typeAnAmount();

    fireEvent.click(screen.getByRole("button", { name: /Select Employee/ }));
    fireEvent.click(screen.getByRole("option", { name: /Bunty R/ }));
    expect(screen.getByRole("heading", { name: QUESTION })).toBeInTheDocument();
    expect(
      screen.getByText(/The salary details you typed for Asha V are not saved/),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Keep editing" }));
    address("/admin/company/payroll");
    expect(screen.getByDisplayValue("32000")).toBeInTheDocument();

    // Pick again, and discard this time: the draft goes, and so does the person.
    fireEvent.click(screen.getByRole("button", { name: /Select Employee/ }));
    fireEvent.click(screen.getByRole("option", { name: /Bunty R/ }));
    fireEvent.click(screen.getByRole("button", { name: "Discard" }));

    await waitFor(() =>
      expect(
        screen.getByText("Address: /admin/company/payroll?tab=structures&employee=u-2"),
      ).toBeInTheDocument(),
    );
    expect(screen.queryByDisplayValue("32000")).toBeNull();
  });

  it("asks before Cancel throws away a dirty draft, and Discard closes the editor", () => {
    renderPanel();
    typeAnAmount();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.getByRole("heading", { name: QUESTION })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Keep editing" }));
    expect(screen.getByDisplayValue("32000")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    fireEvent.click(screen.getByRole("button", { name: "Discard" }));
    expect(screen.queryByDisplayValue("32000")).toBeNull();
    expect(screen.getByRole("button", { name: "Add Salary Structure" })).toBeInTheDocument();
  });

  it("a clean editor moves with no question at all", async () => {
    renderPanel();
    fireEvent.click(screen.getByRole("button", { name: "Add Salary Structure" }));

    fireEvent.click(screen.getByRole("link", { name: "Runs" }));

    await waitFor(() =>
      expect(screen.getByText("Address: /admin/company/payroll?tab=runs")).toBeInTheDocument(),
    );
    expect(screen.queryByRole("heading", { name: QUESTION })).toBeNull();
  });

  it("a moved start date alone is a change worth asking about", () => {
    renderPanel({ ok: true, data: [revision(istFirstOfMonth(-1))] });
    fireEvent.click(screen.getByRole("button", { name: "Add revision" }));
    expect(screen.queryByRole("heading", { name: QUESTION })).toBeNull();

    fireEvent.change(screen.getByLabelText("Start Date"), { target: { value: "2027-04-01" } });
    fireEvent.click(screen.getByRole("link", { name: "Runs" }));

    expect(screen.getByRole("heading", { name: QUESTION })).toBeInTheDocument();
    address("/admin/company/payroll");
  });

  it("the same figure typed a second way is not a change", async () => {
    renderPanel({ ok: true, data: [revision(istFirstOfMonth(-1))] });
    fireEvent.click(screen.getByRole("button", { name: "Edit" }));
    // "30000" and "30000.00" are one amount on the wire.
    fireEvent.change(screen.getByDisplayValue("30000.00"), { target: { value: "30000" } });

    fireEvent.click(screen.getByRole("link", { name: "Runs" }));

    await waitFor(() =>
      expect(screen.getByText("Address: /admin/company/payroll?tab=runs")).toBeInTheDocument(),
    );
    expect(screen.queryByRole("heading", { name: QUESTION })).toBeNull();
  });
});
