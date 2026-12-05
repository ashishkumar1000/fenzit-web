import { describe, expect, it } from "bun:test";
import { render, screen } from "@testing-library/react";
import { ExtrasTable } from "./ExtrasTable";
import { offCycleRow } from "../../../../testing/extrasKit";

// canEdit gates Edit and canCancel gates both cancels, independently: a person
// who may not be edited can still have a staged line cancelled. The rows stay
// readable either way.

type Gate = (id: string) => boolean;
function show(canChange?: Gate, mode: "tab" | "card" = "tab", canEdit?: Gate) {
  const lines = [
    offCycleRow({ id: "a", employeeName: "Asha V", label: "Bonus A" }),
    offCycleRow({ id: "b", employeeName: "Bunty R", label: "Bonus B" }),
  ];
  render(
    <ExtrasTable
      caption="Extras"
      lines={lines}
      monthLocked={false}
      mode={mode}
      canFix={() => true}
      {...(canChange ? { canCancel: (l) => canChange(l.id), canEdit: (l) => canChange(l.id) } : {})}
      {...(canEdit ? { canEdit: (l) => canEdit(l.id) } : {})}
      onAction={() => {}}
    />,
  );
}

describe("ExtrasTable canChange", () => {
  it("defaults to offering Edit and Cancel on every row", () => {
    show();
    expect(screen.getAllByRole("button", { name: /^Edit / })).toHaveLength(2);
    expect(screen.getAllByRole("button", { name: /^Cancel / })).toHaveLength(2);
  });

  it("a refused row has neither Edit nor Cancel; the allowed row keeps both", () => {
    show((id) => id === "a");
    expect(screen.getByRole("button", { name: "Edit Bonus A for Asha V" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cancel Bonus A for Asha V" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Bonus B for Bunty R/ })).toBeNull();
  });

  it("a refused row is still readable: name, reason and amount stay", () => {
    show(() => false);
    expect(screen.queryByRole("button", { name: /^(Edit|Cancel) / })).toBeNull();
    expect(screen.getByText("Bunty R")).toBeInTheDocument();
    expect(screen.getByText("Bonus B")).toBeInTheDocument();
  });

  it("also hides the repeat-group cancel", () => {
    render(
      <ExtrasTable
        caption="Extras"
        lines={[
          offCycleRow({
            repeatGroupId: "g",
            repeatSummary: { lastMonth: "2027-02", stagedLeft: 2, nextStagedMonth: "2026-12" },
          }),
        ]}
        monthLocked={false}
        mode="tab"
        canFix={() => true}
        canCancel={() => false}
        onAction={() => {}}
      />,
    );
    expect(screen.queryByRole("button", { name: /Cancel remaining/ })).toBeNull();
  });

  it("Cancel can stay while Edit is refused", () => {
    show(
      () => true,
      "tab",
      () => false,
    );
    expect(screen.queryByRole("button", { name: /^Edit / })).toBeNull();
    expect(screen.getAllByRole("button", { name: /^Cancel / })).toHaveLength(2);
  });

  it("card mode honours it too", () => {
    show(() => false, "card");
    expect(screen.queryByRole("button", { name: /^Cancel / })).toBeNull();
  });
});
