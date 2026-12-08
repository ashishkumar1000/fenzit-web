import { afterEach, describe, expect, it } from "bun:test";
import { screen } from "@testing-library/react";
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

  it("leaves the add control as the only way forward — no duplicate CTA", () => {
    renderRouted(panel({ employee }));
    expect(screen.getByRole("button", { name: "Add Salary Structure" })).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /Add Salary Structure/ })).toHaveLength(1);
    expect(screen.queryByText(SELECT_TITLE)).toBeNull();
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
