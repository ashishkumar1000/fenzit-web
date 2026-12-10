import { describe, expect, it } from "bun:test";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { sentRequests, setRespond } from "../testing/fetchMock";
import { fmtDay, istFirstOfMonth } from "../features/admin/format";
import {
  BASIC_ID,
  HRA_ID,
  OLD_ID,
  defaultComponents,
  lastSent,
  payroll,
  payrollStandard,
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
    await screen.findByRole("group", { name: "Choose a salary revision" });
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
    // The confirmation owns the date once the save lands: the input above it
    // would otherwise rewrite the sentence with a date the request never
    // carried, while there is no Save left to send it.
    await waitFor(() => expect(screen.queryByLabelText("Start Date")).toBeNull());
    const sent = lastSent("/members/u-a/salary-structures", "PUT");
    expect(sent.body).toEqual({
      effectiveFrom: "2026-12-01",
      lines: [{ componentId: BASIC_ID, amount: "20000.00" }],
    });
  });

  it("opens the revision the address names, from a report row", async () => {
    payroll.structures["u-a"] = [
      structureRow("2026-09-01", [
        {
          componentId: BASIC_ID,
          componentName: "Basic salary",
          amount: "10000.00",
          computedAmount: "10000.00",
        },
      ]),
      structureRow("2026-12-01", [
        {
          componentId: BASIC_ID,
          componentName: "Basic salary",
          amount: "20000.00",
          computedAmount: "20000.00",
        },
      ]),
    ];
    renderPayrollAt("/admin/company/payroll?tab=structures&employee=u-a&revision=2026-09-01");
    await screen.findByText("Salary revisions");

    // The report row's address picks the revision, not only the employee.
    expect(screen.getByRole("radio", { name: `${fmtDay("2026-09-01")}, Past` })).toBeChecked();
    expect(screen.getByText("Past")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Edit" })).toBeNull();
    expect(screen.getByText("₹10,000.00")).toBeTruthy();
  });

  it("brings a linked revision into view inside the strip", async () => {
    payroll.structures["u-a"] = [
      structureRow("2026-09-01", [
        {
          componentId: BASIC_ID,
          componentName: "Basic salary",
          amount: "10000.00",
          computedAmount: "10000.00",
        },
      ]),
      structureRow("2026-12-01", [
        {
          componentId: BASIC_ID,
          componentName: "Basic salary",
          amount: "20000.00",
          computedAmount: "20000.00",
        },
      ]),
    ];

    // The test DOM has no layout: give the strip a viewport and put the
    // chosen chip past its right edge, the way a long revision list does.
    const box = (left: number, right: number) =>
      ({
        left,
        right,
        top: 0,
        bottom: 40,
        width: right - left,
        height: 40,
        x: left,
        y: 0,
        toJSON: () => ({}),
      }) as DOMRect;
    const original = Element.prototype.getBoundingClientRect;
    Element.prototype.getBoundingClientRect = function (this: Element) {
      if (this.tagName === "FIELDSET") return box(0, 400);
      if (this.tagName === "INPUT") return box(380, 520);
      return original.call(this);
    };
    try {
      renderPayrollAt("/admin/company/payroll?tab=structures&employee=u-a&revision=2026-09-01");
      const strip = await screen.findByRole("group", { name: "Choose a salary revision" });
      await waitFor(() => expect(strip.scrollLeft).toBeGreaterThan(0));
    } finally {
      Element.prototype.getBoundingClientRect = original;
    }
  });

  it("shows the revision it just saved once the editor closes", async () => {
    payroll.structures["u-a"] = [
      structureRow(istFirstOfMonth(-1), [
        {
          componentId: BASIC_ID,
          componentName: "Basic salary",
          amount: "10000.00",
          computedAmount: "10000.00",
        },
      ]),
    ];
    // The fake does not store writes: a PUT lands in the fixture, which the
    // revalidation then reads — the same flow the real BE serves.
    setRespond((url) => {
      if (url.includes("/members/u-a/salary-structures")) {
        const last = sentRequests().at(-1);
        if (last?.method === "PUT") {
          const body = last.body as { effectiveFrom: string };
          payroll.structures["u-a"] = [
            ...payroll.structures["u-a"],
            structureRow(body.effectiveFrom, [
              {
                componentId: BASIC_ID,
                componentName: "Basic salary",
                amount: "10000.00",
                computedAmount: "10000.00",
              },
            ]),
          ];
        }
      }
      return payrollStandard(url);
    });
    renderPayrollAt("/admin/company/payroll?tab=structures&employee=u-a");
    await screen.findByText("Salary revisions");
    fireEvent.click(screen.getByRole("button", { name: "Add revision" }));
    const start = (screen.getByLabelText("Start Date") as HTMLInputElement).value;
    fireEvent.click(screen.getByRole("button", { name: "Save Salary Structure" }));
    await screen.findByText("Salary Structure Saved");
    fireEvent.click(screen.getByRole("button", { name: "Done" }));

    // The card opens on the revision just created, not the old salary it was
    // copied from — the strip names it, and it is the scheduled one.
    await screen.findByText("Salary revisions");
    const saved = await screen.findByRole("radio", { name: new RegExp(fmtDay(start)) });
    await waitFor(() => expect(saved).toBeChecked());
    expect(screen.getByText("Scheduled")).toBeTruthy();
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
    fireEvent.click(
      within(dialogLine).getByRole("button", {
        name: /Percent of component for House rent allowance/,
      }),
    );
    fireEvent.click(screen.getByRole("option", { name: "Basic salary" }));
    fireEvent.click(
      within(dialogLine).getByRole("button", { name: /Adjustment for House rent allowance/ }),
    );
    fireEvent.click(screen.getByRole("option", { name: "Add a fixed amount" }));
    expect(
      within(dialogLine).getByRole("button", { name: /Adjustment for House rent allowance/ }),
    ).toHaveTextContent("Add a fixed amount");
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
    // The editor opens on the revision's own date, which the save reuses.
    expect(screen.getByLabelText("Start Date")).toHaveValue("2026-09-01");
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

  it("deleting the last line sends focus to the add control and says what left", async () => {
    renderPayrollAt("/admin/company/payroll?tab=structures&employee=u-a");
    await screen.findByText("Add Salary Structure");
    fireEvent.click(screen.getByRole("button", { name: "Add Salary Structure" }));
    addComponent(/^Basic salary$/);

    fireEvent.click(screen.getByRole("button", { name: "Remove Basic salary" }));

    // The next action is adding one back, so focus goes there — not to an
    // empty list that would need Shift+Tab to leave.
    expect(document.activeElement).toBe(screen.getByRole("button", { name: /Add a component/ }));
    expect(screen.getByText("Basic salary removed.")).toBeInTheDocument();
    // The consequence belongs to the save hint, which already says it.
    expect(
      screen.getByText("Add at least one salary component before saving."),
    ).toBeInTheDocument();
  });

  it("deleting the tail hands focus to the row above it", async () => {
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
          amount: "8000.00",
          computedAmount: "8000.00",
        },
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

    fireEvent.click(screen.getByRole("button", { name: "Remove Old allowance" }));

    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: "Remove House rent allowance" }),
    );
    expect(screen.getByText("Old allowance removed. 2 left.")).toBeInTheDocument();
  });

  it("announces the same component twice by replacing the live-region node", async () => {
    renderPayrollAt("/admin/company/payroll?tab=structures&employee=u-a");
    await screen.findByText("Add Salary Structure");
    fireEvent.click(screen.getByRole("button", { name: "Add Salary Structure" }));
    addComponent(/^Basic salary$/);
    addComponent(/^House rent allowance$/);

    fireEvent.click(screen.getByRole("button", { name: "Remove Basic salary" }));
    const first = screen.getByText("Basic salary removed. 1 left.");

    // Add it back and remove it again: the sentence is identical, so only a
    // fresh node makes a screen reader say it a second time.
    addComponent(/^Basic salary$/);
    fireEvent.click(screen.getByRole("button", { name: "Remove Basic salary" }));
    const second = screen.getByText("Basic salary removed. 1 left.");

    expect(second).not.toBe(first);
  });

  it("clears a percentage base when the component it pointed at is deleted", async () => {
    renderPayrollAt("/admin/company/payroll?tab=structures&employee=u-a");
    await screen.findByText("Add Salary Structure");
    fireEvent.click(screen.getByRole("button", { name: "Add Salary Structure" }));
    addComponent(/^Basic salary$/);
    addComponent(/^House rent allowance$/);

    fireEvent.click(screen.getAllByRole("radio", { name: "Percentage" })[1]);
    fireEvent.change(screen.getByLabelText("House rent allowance percentage"), {
      target: { value: "40" },
    });
    const base = () =>
      screen.getByRole("button", { name: /Percent of component for House rent allowance/ });
    fireEvent.click(base());
    fireEvent.click(screen.getByRole("option", { name: "Basic salary" }));
    expect(base()).toHaveTextContent("Basic salary");

    fireEvent.click(screen.getByRole("button", { name: "Remove Basic salary" }));

    // The base is gone from the structure, so the line asks for it again
    // instead of saving a formula that names a component nobody can see.
    expect(base()).toHaveTextContent("Choose component…");
    expect(screen.getByRole("button", { name: "Save Salary Structure" })).toBeDisabled();
    expect(
      screen.getByText("Choose a base for House rent allowance before saving."),
    ).toBeInTheDocument();
  });

  it("lets a percentage base be cleared by hand", async () => {
    renderPayrollAt("/admin/company/payroll?tab=structures&employee=u-a");
    await screen.findByText("Add Salary Structure");
    fireEvent.click(screen.getByRole("button", { name: "Add Salary Structure" }));
    addComponent(/^Basic salary$/);
    addComponent(/^House rent allowance$/);

    fireEvent.click(screen.getAllByRole("radio", { name: "Percentage" })[1]);
    const base = () =>
      screen.getByRole("button", { name: /Percent of component for House rent allowance/ });
    fireEvent.click(base());
    fireEvent.click(screen.getByRole("option", { name: "Basic salary" }));
    expect(base()).toHaveTextContent("Basic salary");

    // The native select had an empty option; the house dropdown needs the
    // same way back, or a base picked by mistake can only be undone by
    // deleting the row.
    fireEvent.click(base());
    fireEvent.click(screen.getByRole("option", { name: "Clear the base" }));

    expect(base()).toHaveTextContent("Choose component…");
    expect(screen.getByRole("button", { name: "Save Salary Structure" })).toBeDisabled();
  });

  it("tells the owner to add another component when a percentage has no base to pick", async () => {
    renderPayrollAt("/admin/company/payroll?tab=structures&employee=u-a");
    await screen.findByText("Add Salary Structure");
    fireEvent.click(screen.getByRole("button", { name: "Add Salary Structure" }));
    addComponent(/^Basic salary$/);
    fireEvent.click(screen.getByRole("radio", { name: "Percentage" }));

    fireEvent.click(screen.getByRole("button", { name: /Percent of component for Basic salary/ }));

    // The only line cannot be its own base. Say what to do instead of the
    // generic "No match" for a search nobody typed.
    expect(screen.getByText("Add another component above to use as a base.")).toBeInTheDocument();
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("freezes the controls the in-flight save would not carry", async () => {
    // The PUT is held open, so the row's control must not take a click that
    // the in-flight save would not carry.
    const held = new Promise<Response>(() => {});
    setRespond((url) => {
      if (url.includes("/members/u-a/salary-structures")) {
        const calls = sentRequests().filter((request) => request.url === url);
        if (calls[calls.length - 1]?.method === "PUT") return held;
      }
      return payrollStandard(url);
    });
    renderPayrollAt("/admin/company/payroll?tab=structures&employee=u-a");
    await screen.findByText("Add Salary Structure");
    fireEvent.click(screen.getByRole("button", { name: "Add Salary Structure" }));
    fireEvent.change(screen.getByLabelText("Start Date"), { target: { value: "2026-12-01" } });
    addComponent(/^Basic salary$/);
    fireEvent.change(screen.getByLabelText("Basic salary amount"), {
      target: { value: "20000" },
    });

    fireEvent.click(screen.getByRole("button", { name: "Save Salary Structure" }));
    await screen.findByRole("button", { name: "Saving…" });

    // The date above the form writes the same draft the request already
    // carried, so it freezes with the rest of the controls.
    expect(screen.getByLabelText("Start Date")).toBeDisabled();

    const remove = screen.getByRole("button", { name: "Remove Basic salary" });
    expect(remove).toBeDisabled();
    fireEvent.click(remove);
    expect(screen.getByLabelText("Basic salary amount")).toBeInTheDocument();
  });

  it("focuses the add control when the removal mounts it", async () => {
    // One active component: adding it empties the picker, so deleting the
    // line mounts that picker in the very commit that takes focus.
    payroll.components = defaultComponents().filter((component) => component.id === BASIC_ID);
    renderPayrollAt("/admin/company/payroll?tab=structures&employee=u-a");
    await screen.findByText("Add Salary Structure");
    fireEvent.click(screen.getByRole("button", { name: "Add Salary Structure" }));
    addComponent(/^Basic salary$/);
    expect(screen.queryByRole("button", { name: /Add a component/ })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Remove Basic salary" }));

    expect(document.activeElement).toBe(screen.getByRole("button", { name: /Add a component/ }));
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
