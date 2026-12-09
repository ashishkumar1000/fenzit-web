import { afterEach, describe, expect, it } from "bun:test";
import { fireEvent, screen } from "@testing-library/react";
import { StructuresPanel } from "./StructuresPanel";
import {
  defaultComponents,
  payrollComponent,
  structureRow,
} from "../../../../testing/payrollPageKit";
import { member, renderRouted, resetFake } from "../../../../testing/extrasKit";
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

const SELECT_TITLE = "Please select an employee to see their salary details.";
const SELECT_GUIDANCE =
  "Once saved, a salary structure will continue to apply until you save a new one.";
const FIRST_TITLE = "No salary structure has been added for this employee yet.";
const FIRST_GUIDANCE = "Please add the first salary structure to start calculating their salary.";

function panel(overrides: Partial<Parameters<typeof StructuresPanel>[0]> = {}) {
  return (
    <StructuresPanel
      members={{ ok: true, data: [member("u-1", "Asha V")] }}
      employee={null}
      structures={{ ok: true, data: [] }}
      components={{ ok: true, data: defaultComponents() }}
      settings={settings}
      {...overrides}
    />
  );
}

describe("Structures panel: before an employee is picked", () => {
  it("draws the setup state instead of a bare line", () => {
    renderRouted(panel());
    expect(screen.getByText(SELECT_TITLE)).toBeInTheDocument();
    expect(screen.getByText(SELECT_GUIDANCE)).toBeInTheDocument();
  });

  it("keeps the employee picker as the way forward", () => {
    renderRouted(panel());
    expect(screen.getByRole("button", { name: /Select Employee/ })).toBeInTheDocument();
  });

  it("never pretends the employee list is empty when the team read failed", () => {
    renderRouted(panel({ members: { ok: false } }));
    expect(screen.getByText(/could not load the salary structures/)).toBeInTheDocument();
    expect(screen.queryByText(SELECT_TITLE)).toBeNull();
  });
});

describe("Structures panel: an employee with no revision yet", () => {
  const employee = member("u-1", "Asha V");

  it("draws the setup state under the picked employee", () => {
    renderRouted(panel({ employee }));
    expect(screen.getByText("Asha V · E-u-1")).toBeInTheDocument();
    expect(screen.getByText(FIRST_TITLE)).toBeInTheDocument();
    expect(screen.getByText(FIRST_GUIDANCE)).toBeInTheDocument();
  });

  it("scrolls the editor into view when Add Salary Structure is clicked", async () => {
    const scrolled: Element[] = [];
    const original = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = function scrollIntoView(this: Element) {
      scrolled.push(this);
    };
    try {
      renderRouted(panel({ employee }));
      fireEvent.click(screen.getByRole("button", { name: "Add Salary Structure" }));
      // Two frames, then the scroll (the editor must exist first).
      await new Promise((resolve) => setTimeout(resolve, 60));
      expect(scrolled).toHaveLength(1);
      expect(scrolled[0].textContent).toContain("Start Date");
    } finally {
      Element.prototype.scrollIntoView = original;
    }
  });

  it("puts the start date under the employee picker, before the note it explains", () => {
    renderRouted(panel({ employee }));
    fireEvent.click(screen.getByRole("button", { name: "Add Salary Structure" }));

    const picker = screen.getByRole("button", { name: /Select Employee/ });
    const date = screen.getByLabelText("Start Date");
    const note = screen.getByText(/Starts from/);
    const follows = (first: Element, second: Element) =>
      first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING;

    expect(follows(picker, date)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(follows(date, note)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it("leaves the add control as the only way forward — no duplicate CTA", () => {
    renderRouted(panel({ employee }));
    expect(screen.getByRole("button", { name: "Add Salary Structure" })).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /Add Salary Structure/ })).toHaveLength(1);
    expect(screen.queryByText(SELECT_TITLE)).toBeNull();
  });

  it("opens the editor in place and keeps the employee picker", () => {
    renderRouted(panel({ employee }));
    fireEvent.click(screen.getByRole("button", { name: "Add Salary Structure" }));
    expect(screen.getByLabelText("Start Date")).toBeInTheDocument();
    // Switching employees is still one control away: the edit is discarded and
    // the new employee loads, same as before the merge.
    expect(screen.getByRole("button", { name: /Select Employee/ })).toBeInTheDocument();
    // The list's own CTA steps aside while its form is open.
    expect(screen.queryByRole("button", { name: "Add Salary Structure" })).toBeNull();
  });

  it("says why Save is blocked and ties the reason to the button", () => {
    renderRouted(panel({ employee }));
    fireEvent.click(screen.getByRole("button", { name: "Add Salary Structure" }));
    fireEvent.click(screen.getByRole("button", { name: /Add a component/ }));
    fireEvent.click(screen.getByRole("option", { name: "Basic salary" }));

    const blocked = screen.getByText(/Enter an amount for Basic salary/);
    const save = screen.getByRole("button", { name: "Save Salary Structure" });
    expect(blocked.id).not.toBe("");
    expect(save).toHaveAttribute("aria-describedby", blocked.id);
    expect(save).toBeDisabled();

    fireEvent.change(screen.getByPlaceholderText("20000.00"), { target: { value: "20000" } });
    expect(screen.queryByText(/Enter an amount/)).toBeNull();
    expect(save).not.toHaveAttribute("aria-describedby");
  });

  it("brings the list back when the edit is cancelled", () => {
    renderRouted(panel({ employee }));
    fireEvent.click(screen.getByRole("button", { name: "Add Salary Structure" }));
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByLabelText("Start Date")).toBeNull();
    expect(screen.getByRole("button", { name: "Add Salary Structure" })).toBeInTheDocument();
  });

  it("drops the setup state once a revision exists", () => {
    renderRouted(
      panel({
        employee,
        structures: {
          ok: true,
          data: [
            structureRow("2026-11-01", [
              {
                componentId: payrollComponent("c-1", "Basic salary", true).id,
                componentName: "Basic salary",
                amount: "30000.00",
                computedAmount: "30000.00",
              },
            ]),
          ],
        },
      }),
    );
    expect(screen.queryByText(FIRST_TITLE)).toBeNull();
    expect(screen.getByText("Basic salary")).toBeInTheDocument();
  });

  it("a failed read of this employee's revisions is a failure, not a fresh start", () => {
    renderRouted(panel({ employee, structures: { ok: false } }));
    expect(screen.getByText(/could not load the salary details for Asha V/)).toBeInTheDocument();
    expect(screen.queryByText(FIRST_TITLE)).toBeNull();
  });
});
