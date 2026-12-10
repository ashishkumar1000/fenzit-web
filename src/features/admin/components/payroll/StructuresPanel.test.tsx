import { afterEach, describe, expect, it } from "bun:test";
import { fireEvent, screen } from "@testing-library/react";
import { useState } from "react";
import { StructuresPanel } from "./StructuresPanel";
import {
  BASIC_ID,
  defaultComponents,
  payrollComponent,
  structureRow,
} from "../../../../testing/payrollPageKit";
import { member, renderRouted, resetFake } from "../../../../testing/extrasKit";
import { fmtDay, istFirstOfMonth, istToday } from "../../format";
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

type PanelProps = Parameters<typeof StructuresPanel>[0];

/** The panel, with a control that flips the structure read to failed — the
 *  revalidation case a static render cannot reach. */
function BreakingPanel({ employee }: { employee: PanelProps["employee"] }) {
  const [structures, setStructures] = useState<PanelProps["structures"]>({ ok: true, data: [] });
  return (
    <div>
      <button type="button" onClick={() => setStructures({ ok: false })}>
        Break the salary read
      </button>
      <StructuresPanel
        members={{ ok: true, data: [member("u-1", "Asha V")] }}
        employee={employee}
        structures={structures}
        components={{ ok: true, data: defaultComponents() }}
        settings={settings}
      />
    </div>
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

  it("scrolls the card's head into view when the editor opens", async () => {
    const scrolled: Element[] = [];
    const original = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = function scrollIntoView(this: Element) {
      scrolled.push(this);
    };
    try {
      renderRouted(panel({ employee }));
      fireEvent.click(screen.getByRole("button", { name: "Add Salary Structure" }));
      // Two frames, then the scroll (the row must exist first).
      await new Promise((resolve) => setTimeout(resolve, 60));
      expect(scrolled).toHaveLength(1);
      // The target is the picker row the date was added to, not the editor
      // body: the owner lands on the employee and the start date.
      expect(scrolled[0].contains(screen.getByRole("button", { name: /Select Employee/ }))).toBe(
        true,
      );
      expect(scrolled[0].textContent).toContain("Start Date");
    } finally {
      Element.prototype.scrollIntoView = original;
    }
  });

  it("keeps the start date after the employee picker and before the note it explains", () => {
    renderRouted(panel({ employee }));
    fireEvent.click(screen.getByRole("button", { name: "Add Salary Structure" }));

    const picker = screen.getByRole("button", { name: /Select Employee/ });
    const date = screen.getByLabelText("Start Date");
    const note = screen.getByText(/Starts from/);
    // Document order, which the row's layout follows. The two fields sharing
    // one line is a rendered property; it is checked in the browser.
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
    // The date belongs to the edit: no editor, no date.
    expect(screen.queryByLabelText("Start Date")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Add Salary Structure" }));
    expect(screen.getByLabelText("Start Date")).toHaveValue(istToday());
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

  it("takes the start date away when the read fails under an open editor", () => {
    renderRouted(<BreakingPanel employee={employee} />);
    fireEvent.click(screen.getByRole("button", { name: "Add Salary Structure" }));
    expect(screen.getByLabelText("Start Date")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Break the salary read" }));

    // The date writes the draft the failed card would have saved: with no
    // editor under it, it has no job and must not stand there live.
    expect(screen.queryByLabelText("Start Date")).toBeNull();
    expect(screen.getByText(/could not load the salary details for Asha V/)).toBeInTheDocument();
  });
});

describe("Structures panel: an employee whose salary already exists", () => {
  const employee = member("u-1", "Asha V");
  const revision = (effectiveFrom: string, amount = "30000.00") =>
    structureRow(effectiveFrom, [
      {
        componentId: BASIC_ID,
        componentName: "Basic salary",
        amount,
        computedAmount: amount,
      },
    ]);

  it("does not offer to add a salary that is already there", () => {
    renderRouted(panel({ employee, structures: { ok: true, data: [revision("2000-01-01")] } }));

    // The header's job is done: the salary is edited, or a later revision
    // scheduled, from the archive below.
    expect(screen.queryByRole("button", { name: "Add Salary Structure" })).toBeNull();
    expect(screen.getByRole("heading", { name: "Salary revisions" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add revision" })).toBeInTheDocument();
  });

  it("opens on the revision in force, with the others one pick away", () => {
    const lastMonth = istFirstOfMonth(-1);
    const nextMonth = istFirstOfMonth(1);
    renderRouted(
      panel({
        employee,
        structures: { ok: true, data: [revision(lastMonth), revision(nextMonth)] },
      }),
    );

    // The salary being paid now, not the raise dated ahead.
    expect(screen.getByRole("radio", { name: `${fmtDay(lastMonth)}, Current` })).toBeChecked();
    const scheduled = screen.getByRole("radio", { name: `${fmtDay(nextMonth)}, Scheduled` });
    expect(scheduled).not.toBeChecked();

    // The scheduled raise is listed and can be looked at without changing it.
    fireEvent.click(scheduled);
    expect(scheduled).toBeChecked();
    expect(screen.getByRole("radio", { name: `${fmtDay(lastMonth)}, Current` })).not.toBeChecked();
  });

  it("anchors the in-force revision to the month's first day, not to today", () => {
    const firstOfMonth = istFirstOfMonth();
    renderRouted(
      panel({
        employee,
        structures: { ok: true, data: [revision(firstOfMonth)] },
      }),
    );

    expect(screen.getByRole("radio", { name: `${fmtDay(firstOfMonth)}, Current` })).toBeChecked();
  });

  it("treats a revision dated inside this month as scheduled, not current", () => {
    const lastMonth = istFirstOfMonth(-1);
    const midThisMonth = `${istFirstOfMonth().slice(0, 8)}15`;
    renderRouted(
      panel({
        employee,
        structures: { ok: true, data: [revision(lastMonth), revision(midThisMonth)] },
      }),
    );

    // The in-force revision is anchored to the 1st, as the BE resolves it.
    expect(screen.getByRole("radio", { name: `${fmtDay(lastMonth)}, Current` })).toBeChecked();
    const scheduled = screen.getByRole("radio", { name: `${fmtDay(midThisMonth)}, Scheduled` });
    fireEvent.click(scheduled);
    expect(scheduled).toBeChecked();
  });

  it("shows a replaced revision as a past record, with no Edit", () => {
    const twoMonthsAgo = istFirstOfMonth(-2);
    const lastMonth = istFirstOfMonth(-1);
    renderRouted(
      panel({
        employee,
        structures: {
          ok: true,
          data: [revision(twoMonthsAgo, "10000.00"), revision(lastMonth, "20000.00")],
        },
      }),
    );

    fireEvent.click(screen.getByRole("radio", { name: new RegExp(fmtDay(twoMonthsAgo)) }));

    // The record is readable, but editing it would rewrite what was paid.
    expect(screen.queryByRole("button", { name: "Edit" })).toBeNull();
    expect(screen.getByText(/This revision has been replaced/)).toBeInTheDocument();
    expect(screen.getAllByText("₹10,000.00").length).toBe(1);
  });

  it("keeps Edit on the current revision", () => {
    const lastMonth = istFirstOfMonth(-1);
    renderRouted(panel({ employee, structures: { ok: true, data: [revision(lastMonth)] } }));

    expect(screen.getByRole("button", { name: "Edit" })).toBeInTheDocument();
  });

  it("names what the viewed revision pays, once", () => {
    const lastMonth = istFirstOfMonth(-1);
    renderRouted(panel({ employee, structures: { ok: true, data: [revision(lastMonth)] } }));

    // The line carries its own amount, the headline names the total; the
    // exact-money text appears once, in the table.
    expect(screen.getAllByText("₹30,000.00").length).toBe(1);
    expect(screen.getByText("₹30,000.00 monthly gross")).toBeInTheDocument();
    expect(screen.queryByText("Monthly gross")).toBeNull();
  });

  it("says it does not know the gross rather than printing a partial total", () => {
    const lastMonth = istFirstOfMonth(-1);
    // A line the BE could not price: no computed amount and no stored amount.
    const unpriced = structureRow(lastMonth, [
      {
        componentId: BASIC_ID,
        componentName: "Basic salary",
        formula: { kind: "const", value: 30000 },
      },
    ]);
    renderRouted(panel({ employee, structures: { ok: true, data: [unpriced] } }));

    expect(screen.getByText("This salary does not add up.")).toBeInTheDocument();
    expect(screen.queryByText("Monthly gross")).toBeNull();
  });

  it("does not price a revision that has no lines at all", () => {
    const lastMonth = istFirstOfMonth(-1);
    renderRouted(
      panel({ employee, structures: { ok: true, data: [structureRow(lastMonth, [])] } }),
    );

    expect(screen.getByText("This salary does not add up.")).toBeInTheDocument();
    expect(screen.queryByText("₹0.00")).toBeNull();
  });

  it("reads a blank computed amount as no value, never as zero", () => {
    const lastMonth = istFirstOfMonth(-1);
    const blank = structureRow(lastMonth, [
      {
        componentId: BASIC_ID,
        componentName: "Basic salary",
        // The wire type allows a string; a blank one is not ₹0.00.
        computedAmount: "",
      },
    ]);
    renderRouted(panel({ employee, structures: { ok: true, data: [blank] } }));

    expect(screen.getByText("This salary does not add up.")).toBeInTheDocument();
    expect(screen.queryByText("₹0.00")).toBeNull();
  });

  it("adds the revision in the first month without one, never over an agreed raise", () => {
    const nextMonth = istFirstOfMonth(1);
    const monthAfter = istFirstOfMonth(2);
    renderRouted(panel({ employee, structures: { ok: true, data: [revision(nextMonth)] } }));

    fireEvent.click(screen.getByRole("button", { name: "Add revision" }));
    // Saving on the existing date would replace that raise, not add one.
    expect(screen.getByLabelText("Start Date")).toHaveValue(monthAfter);
  });

  it("explains Add revision and Edit in place, beside each button", () => {
    const lastMonth = istFirstOfMonth(-1);
    renderRouted(panel({ employee, structures: { ok: true, data: [revision(lastMonth)] } }));

    expect(screen.getByRole("button", { name: "What does Add revision do?" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "What does Edit do?" })).toBeInTheDocument();
    // The tips say what each one does with the dates and the amounts.
    expect(screen.getByText("Revise salary for next month")).toBeInTheDocument();
    expect(screen.getByText(/Updates the amounts from the same start date/)).toBeInTheDocument();
  });

  it("says when no salary is in force yet", () => {
    const nextMonth = istFirstOfMonth(1);
    renderRouted(panel({ employee, structures: { ok: true, data: [revision(nextMonth)] } }));

    expect(
      screen.getByText(
        `No salary is in force yet. The first revision starts on ${fmtDay(nextMonth)}.`,
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText("Current")).toBeNull();
  });

  it("opens a new revision from the salary in force, from next month", () => {
    const lastMonth = istFirstOfMonth(-1);
    renderRouted(panel({ employee, structures: { ok: true, data: [revision(lastMonth)] } }));
    fireEvent.click(screen.getByRole("button", { name: "Add revision" }));

    // The lines are copied, so a raise is an edit of what is paid now, and
    // the date is the first month the BE can use it from.
    expect(screen.getByLabelText("Start Date")).toHaveValue(istFirstOfMonth(1));
    expect(screen.getByDisplayValue("30000.00")).toBeInTheDocument();
  });
});
