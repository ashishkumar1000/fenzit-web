import { describe, expect, it, mock } from "bun:test";
import { fireEvent, render, screen } from "@testing-library/react";
import { ExtrasTable } from "./ExtrasTable";
import { offCycleRow } from "../../../../testing/extrasKit";

const repeat = (lastMonth: string, stagedLeft = 2) => ({
  repeatGroupId: "g-1",
  repeatSummary: { lastMonth, stagedLeft, nextStagedMonth: "2026-12" },
});

function show(lines = [offCycleRow({})], extra: { mode?: "tab" | "card"; locked?: boolean } = {}) {
  const onAction = mock();
  render(
    <ExtrasTable
      caption="Extra payments for November 2026"
      lines={lines}
      monthLocked={extra.locked ?? false}
      mode={extra.mode ?? "tab"}
      canFix={() => true}
      onAction={onAction}
    />,
  );
  return onAction;
}

describe("Extras table: row buttons carry their row", () => {
  it("names Edit, Cancel and the group cancel with the reason and the employee", () => {
    show([offCycleRow({ label: "Diwali bonus", ...repeat("2027-02") })]);
    expect(
      screen.getByRole("button", { name: "Edit Diwali bonus for Asha V" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Cancel Diwali bonus for Asha V" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Cancel remaining months of Diwali bonus for Asha V" }),
    ).toBeInTheDocument();
  });

  it("two rows never share a button name", () => {
    show([
      offCycleRow({ id: "a", label: "Bonus" }),
      offCycleRow({ id: "b", label: "Bonus", employeeName: "Bunty R" }),
    ]);
    expect(
      screen.getAllByRole("button", { name: /^Edit / }).map((b) => b.getAttribute("aria-label")),
    ).toEqual(["Edit Bonus for Asha V", "Edit Bonus for Bunty R"]);
  });

  it("an applied line offers Fix with a new line, named with its row", () => {
    show([offCycleRow({ status: "applied" })]);
    expect(
      screen.getByRole("button", { name: "Fix Festival bonus for Asha V with a new line" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Edit / })).toBeNull();
    expect(screen.queryByRole("button", { name: /^Cancel / })).toBeNull();
  });

  it("a locked month offers no edit or cancel", () => {
    show([offCycleRow({ status: "staged" })], { locked: true });
    expect(screen.queryByRole("button", { name: /^(Edit|Cancel) / })).toBeNull();
  });

  it("the profile card mode offers cancels only, never Edit or Fix", () => {
    show([offCycleRow({}), offCycleRow({ id: "x", status: "applied" })], { mode: "card" });
    expect(screen.getAllByRole("button", { name: /^Cancel / })).toHaveLength(1);
    expect(screen.queryByRole("button", { name: /^Edit / })).toBeNull();
    expect(screen.queryByRole("button", { name: /with a new line/ })).toBeNull();
  });

  it("clicking reports the action with its line", () => {
    const line = offCycleRow({});
    const onAction = show([line]);
    fireEvent.click(screen.getByRole("button", { name: "Edit Festival bonus for Asha V" }));
    expect(onAction).toHaveBeenCalledWith({ type: "edit", line });
  });
});

describe("Extras table: the repeat badge", () => {
  it("shows 'Repeats until' while later months remain", () => {
    show([offCycleRow({ month: "2026-11", ...repeat("2027-02") })]);
    expect(screen.getByText("Repeats until February 2027")).toBeInTheDocument();
  });

  it("is hidden on the last remaining repeat line", () => {
    show([offCycleRow({ month: "2027-02", ...repeat("2027-02", 1) })]);
    expect(screen.queryByText(/Repeats until/)).toBeNull();
  });

  it("is absent for a one-off line", () => {
    show([offCycleRow({})]);
    expect(screen.queryByText(/Repeats until/)).toBeNull();
  });
});

describe("Extras table: what each line says", () => {
  it("tells a recovery from an earning and shows signed money", () => {
    show([
      offCycleRow({ id: "r", amount: -500, label: "Advance" }),
      offCycleRow({ id: "w", tag: "wage", label: "Arrears" }),
    ]);
    expect(screen.getByText("Recovery")).toBeInTheDocument();
    expect(screen.getByText("Earning · PF applies")).toBeInTheDocument();
    expect(screen.getAllByText("−₹500.00").length).toBeGreaterThan(0);
  });

  it("shows the carried part of a partly recovered applied recovery and totals", () => {
    show([offCycleRow({ status: "applied", amount: -1000, recoveredAmount: 400 })]);
    expect(
      screen.getByText(/₹400\.00 recovered\. ₹600\.00 will be recovered from the next salary\./),
    ).toBeInTheDocument();
    expect(screen.getByText("Carried to the next salary")).toBeInTheDocument();
  });

  it("an unnamed employee still renders a row", () => {
    show([offCycleRow({ employeeName: null })]);
    expect(screen.getByRole("button", { name: /^Edit Festival bonus for / })).toBeInTheDocument();
  });

  it("the Staged tip is a labelled button; Applied rows have none", () => {
    show([offCycleRow({ id: "a" }), offCycleRow({ id: "b", status: "applied" })]);
    expect(screen.getAllByRole("button", { name: "What does Staged mean?" })).toHaveLength(1);
  });
});
