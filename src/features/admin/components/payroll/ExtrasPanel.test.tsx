import { afterEach, describe, expect, it } from "bun:test";
import { fireEvent, screen } from "@testing-library/react";
import { ExtrasPanel } from "./ExtrasPanel";
import {
  fake,
  offCycleRow,
  panelData,
  renderRouted,
  resetFake,
} from "../../../../testing/extrasKit";

afterEach(resetFake);

const addButton = () => screen.getByRole("button", { name: "Add extra payment" });

describe("Extra payments tab: when Add is allowed", () => {
  it("is enabled in the unlocked salary month, with no reason line", () => {
    renderRouted(<ExtrasPanel data={panelData()} />);
    expect(addButton()).toBeEnabled();
    expect(screen.queryByText(/can only be added/)).toBeNull();
  });

  it("another month: disabled, and the reason names the salary month", () => {
    renderRouted(<ExtrasPanel data={panelData({ month: "2026-10" })} />);
    expect(addButton()).toBeDisabled();
    const reason = screen.getByText("Extra payments can only be added to November 2026.");
    expect(addButton().getAttribute("aria-describedby")).toBe(reason.id);
  });

  it("a locked month says it is locked", () => {
    renderRouted(<ExtrasPanel data={panelData({ monthLocked: true })} />);
    expect(addButton()).toBeDisabled();
    expect(screen.getByText("November 2026 is locked.")).toBeInTheDocument();
  });

  it("locked wins over other-month: the user is told the viewed month is locked", () => {
    renderRouted(<ExtrasPanel data={panelData({ month: "2026-10", monthLocked: true })} />);
    expect(screen.getByText("October 2026 is locked.")).toBeInTheDocument();
    expect(screen.queryByText(/can only be added/)).toBeNull();
  });

  it("an unreadable employee list disables Add and says to reload", () => {
    renderRouted(<ExtrasPanel data={panelData({ members: { ok: false } })} />);
    expect(addButton()).toBeDisabled();
    // The reason the button points at; the empty card's helper says it too.
    const reasonId = addButton().getAttribute("aria-describedby");
    expect(reasonId).not.toBeNull();
    expect(document.getElementById(reasonId ?? "")?.textContent).toMatch(/Reload the page/);
  });

  it("a disabled Add opens nothing", () => {
    renderRouted(<ExtrasPanel data={panelData({ month: "2026-10" })} />);
    fireEvent.click(addButton());
    expect(
      screen
        .queryByRole("dialog", { hidden: true, name: "Add extra payment" })
        ?.hasAttribute("open"),
    ).not.toBe(true);
  });
});

describe("Extra payments tab: header", () => {
  it("keeps the month nav and Add together in the header, nav first", () => {
    renderRouted(<ExtrasPanel data={panelData()} />);
    const title = screen.getByRole("heading", { name: "Extra payments" });
    const nav = screen.getByRole("navigation", { name: "Month" });
    const add = addButton();
    const head = title.parentElement;
    expect(head?.firstElementChild).toBe(title);
    expect(head).toContainElement(nav);
    expect(head).toContainElement(add);
    expect(nav.compareDocumentPosition(add) & Node.DOCUMENT_POSITION_FOLLOWING).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
  });

  it("keeps the month steps' names and the way back from another month", () => {
    renderRouted(<ExtrasPanel data={panelData({ month: "2026-10" })} />);
    expect(screen.getByRole("link", { name: "Previous month" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Next month" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to November 2026" })).toBeInTheDocument();
  });
});

describe("Extra payments tab: lists and empty states", () => {
  it("says there are none for the month, as a heading under the card title", () => {
    renderRouted(<ExtrasPanel data={panelData()} />);
    expect(
      screen.getByRole("heading", { level: 3, name: "No extra payments for November 2026." }),
    ).toBeInTheDocument();
  });

  it("names the filtered employee in the empty state and offers Show everyone", () => {
    const data = panelData();
    const filter = data.members.ok ? data.members.data[0] : null;
    renderRouted(<ExtrasPanel data={{ ...data, filter }} />);
    expect(screen.getByText("No extra payments for Asha V in November 2026.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Show everyone" })).toBeInTheDocument();
  });

  it("points at the header's Add action without repeating it in the card", () => {
    renderRouted(<ExtrasPanel data={panelData()} />);
    expect(
      screen.getByText(
        "Add a one-time extra payment or deduction to an employee's salary this month.",
      ),
    ).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Add extra payment" })).toHaveLength(1);
  });

  it("points another month at the salary month instead of inviting an Add", () => {
    renderRouted(<ExtrasPanel data={panelData({ month: "2026-10" })} />);
    expect(
      screen.getByText("Extra payments added in the salary month show here."),
    ).toBeInTheDocument();
    expect(screen.queryByText(/one-time extra payment/)).toBeNull();
  });

  it("says the month is locked rather than talking about the salary month", () => {
    renderRouted(<ExtrasPanel data={panelData({ monthLocked: true })} />);
    expect(
      screen.getByText("This month is locked. Extra payments for it can no longer be added."),
    ).toBeInTheDocument();
    expect(screen.queryByText(/one-time extra payment/)).toBeNull();
  });

  it("says the employee list could not load when its read failed", () => {
    renderRouted(<ExtrasPanel data={panelData({ members: { ok: false } })} />);
    expect(
      screen.getByText(
        "The employee list could not load. Reload the page to add an extra payment.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/one-time extra payment/)).toBeNull();
  });

  it("a failed list says so instead of an empty table", () => {
    renderRouted(<ExtrasPanel data={panelData({ lines: { ok: false } })} />);
    expect(screen.getByText("We could not load the extra payments.")).toBeInTheDocument();
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("an unknown ?employee= says so and still shows everyone", () => {
    renderRouted(<ExtrasPanel data={panelData({ employeeNotFound: true })} />);
    expect(
      screen.getByText("We could not find that employee. Showing all employees."),
    ).toBeInTheDocument();
  });
});

describe("Extra payments tab: Fix with a new line", () => {
  const applied = offCycleRow({
    id: "oc-9",
    status: "applied",
    label: "Diwali bonus",
    month: "2026-11",
  });

  it("opens the add dialog with that employee chosen and focus in the Reason field", () => {
    renderRouted(
      <ExtrasPanel
        data={panelData({ lines: { ok: true, data: [applied] }, allLines: [applied] })}
      />,
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Fix Diwali bonus for Asha V with a new line" }),
    );
    const dialog = screen.getByRole("dialog", { name: "Add extra payment" });
    expect(dialog).toHaveAttribute("open");
    expect(screen.getByRole("button", { name: /Employee/ })).toHaveTextContent("Asha V");
    expect(document.activeElement).toBe(screen.getByRole("textbox", { name: "Reason" }));
    expect(fake.posted).toHaveLength(0);
  });

  it("is withheld while the salary month is locked; the paid line explains instead", () => {
    renderRouted(
      <ExtrasPanel
        data={panelData({
          monthLocked: true,
          lines: { ok: true, data: [applied] },
          allLines: [applied],
        })}
      />,
    );
    expect(screen.queryByRole("button", { name: /Fix .* with a new line/ })).toBeNull();
    expect(screen.getByText(/Paid lines cannot change/)).toBeInTheDocument();
  });

  it("from another month it still adds to the SALARY month, and the dialog says which", () => {
    const old = offCycleRow({
      id: "oc-7",
      status: "applied",
      month: "2026-10",
      label: "Old bonus",
    });
    renderRouted(
      <ExtrasPanel
        data={panelData({ month: "2026-10", lines: { ok: true, data: [old] }, allLines: [old] })}
      />,
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Fix Old bonus for Asha V with a new line" }),
    );
    expect(screen.getByRole("dialog", { name: "Add extra payment" })).toHaveTextContent(
      "Month: November 2026",
    );
  });

  it("is not offered for an employee who is no longer active", () => {
    const gone = offCycleRow({
      id: "oc-8",
      status: "applied",
      membershipId: "m-gone",
      employeeName: "Old Hand",
    });
    renderRouted(
      <ExtrasPanel data={panelData({ lines: { ok: true, data: [gone] }, allLines: [gone] })} />,
    );
    expect(screen.queryByRole("button", { name: /Fix .* with a new line/ })).toBeNull();
  });
});

describe("Extra payments tab: cancel", () => {
  it("opens the cancel dialog with Keep it focused first", () => {
    const line = offCycleRow({});
    renderRouted(
      <ExtrasPanel data={panelData({ lines: { ok: true, data: [line] }, allLines: [line] })} />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Cancel Festival bonus for Asha V" }));
    expect(screen.getByRole("dialog", { name: "Cancel extra payment" })).toHaveAttribute("open");
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Keep it" }));
  });
});
