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
    expect(screen.getByText(/Reload the page to add an extra payment/)).toBeInTheDocument();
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

describe("Extra payments tab: lists and empty states", () => {
  it("says there are none for the month", () => {
    renderRouted(<ExtrasPanel data={panelData()} />);
    expect(screen.getByText("No extra payments for November 2026.")).toBeInTheDocument();
  });

  it("names the filtered employee in the empty state and offers Show everyone", () => {
    const data = panelData();
    const filter = data.members.ok ? data.members.data[0] : null;
    renderRouted(<ExtrasPanel data={{ ...data, filter }} />);
    expect(screen.getByText("No extra payments for Asha V in November 2026.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Show everyone" })).toBeInTheDocument();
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
