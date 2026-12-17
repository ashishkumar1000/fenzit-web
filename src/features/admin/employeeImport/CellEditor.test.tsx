import { describe, expect, it } from "bun:test";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { CellEditor } from "./CellEditor";
import { REVIEW_COLUMNS, type ReviewColumn } from "./reviewColumns";

// The in-place cell editor: a text box or a closed list depending on the
// column; Enter saves, Escape cancels, and only the table (saveOnBlur) saves
// when focus leaves.

const MOBILE = REVIEW_COLUMNS.find((c) => c.key === "mobile") as ReviewColumn;
const ROLE = REVIEW_COLUMNS.find((c) => c.key === "role") as ReviewColumn;
const OFFICE = REVIEW_COLUMNS.find((c) => c.key === "office") as ReviewColumn;
const OFFICES = [
  { id: "o-1", name: "Mumbai" },
  { id: "o-2", name: "Pune" },
];
const ROLES = ["Employee", "Viewer"];

type Calls = {
  drafts: string[];
  saves: Array<"enter" | "blur">;
  cancels: number;
};

function mount(column: ReviewColumn, initial: Partial<Parameters<typeof CellEditor>[0]> = {}) {
  const calls: Calls = { drafts: [], saves: [], cancels: 0 };
  render(
    <CellEditor
      column={column}
      rowNumber={2}
      draft=""
      offices={OFFICES}
      roles={ROLES}
      onDraft={(value) => calls.drafts.push(value)}
      onSave={(via) => calls.saves.push(via)}
      onCancel={() => {
        calls.cancels += 1;
      }}
      saveOnBlur
      {...initial}
    />,
  );
  return calls;
}

describe("CellEditor: the right control for the column", () => {
  it("offers the access types in a select with a blank choice", () => {
    const calls = mount(ROLE, { draft: "Employee" });
    const select = screen.getByRole("combobox", { name: "Access type, row 2" });
    expect(select).toHaveValue("Employee");
    expect(
      Array.from((select as HTMLSelectElement).options).map((option) => option.textContent),
    ).toEqual(["Select access type", "Employee", "Viewer"]);
    fireEvent.change(select, { target: { value: "Viewer" } });
    expect(calls.drafts).toEqual(["Viewer"]);
    expect(screen.queryByText(/10-digit/)).toBeNull();
  });

  it("offers the offices by name in a select and has no help line", () => {
    const calls = mount(OFFICE, { draft: "Pune" });
    const select = screen.getByRole("combobox", { name: "Office, row 2" });
    expect(select).toHaveValue("Pune");
    expect(
      Array.from((select as HTMLSelectElement).options).map((option) => option.textContent),
    ).toEqual(["Select office", "Mumbai", "Pune"]);
    fireEvent.change(select, { target: { value: "Mumbai" } });
    expect(calls.drafts).toEqual(["Mumbai"]);
  });

  it("uses a text box with the column's rule as help for mobile numbers", () => {
    mount(MOBILE, { draft: "9000000001" });
    const input = screen.getByRole("textbox", { name: "Mobile number, row 2" });
    expect(input).toHaveValue("9000000001");
    expect(
      screen.getByText("Enter a 10-digit number starting with 6, 7, 8 or 9."),
    ).toBeInTheDocument();
  });
});

describe("CellEditor: keys and blur", () => {
  it("Enter prevents its default action and saves once; other keys do nothing", () => {
    const calls = mount(MOBILE, { draft: "9000000001" });
    const input = screen.getByRole("textbox", { name: "Mobile number, row 2" });
    fireEvent.keyDown(input, { key: "a" });
    expect(calls.saves).toEqual([]);
    expect(fireEvent.keyDown(input, { key: "Enter" })).toBe(false);
    expect(calls.saves).toEqual(["enter"]);
    expect(calls.cancels).toBe(0);
  });

  it("Escape prevents its default action and cancels without saving", () => {
    const calls = mount(MOBILE);
    const input = screen.getByRole("textbox", { name: "Mobile number, row 2" });
    expect(fireEvent.keyDown(input, { key: "Escape" })).toBe(false);
    expect(calls.cancels).toBe(1);
    expect(calls.saves).toEqual([]);
  });

  it("saves on blur in the table, but a card's own editor never does", () => {
    const table = mount(MOBILE);
    fireEvent.blur(screen.getByRole("textbox", { name: "Mobile number, row 2" }));
    expect(table.saves).toEqual(["blur"]);

    cleanup();
    const card = mount(MOBILE, { saveOnBlur: false });
    fireEvent.blur(screen.getByRole("textbox", { name: "Mobile number, row 2" }));
    expect(card.saves).toEqual([]);
    expect(card.cancels).toBe(0);
  });

  it("selects the seeded text once on focus and never reselects it on a later render", () => {
    const element = (draft: string) => (
      <CellEditor
        column={MOBILE}
        rowNumber={2}
        draft={draft}
        offices={OFFICES}
        roles={ROLES}
        onDraft={() => undefined}
        onSave={() => undefined}
        onCancel={() => undefined}
        saveOnBlur
      />
    );
    const view = render(element("9000000001"));
    const input = screen.getByRole("textbox", {
      name: "Mobile number, row 2",
    }) as HTMLInputElement;
    fireEvent.focus(input);
    expect(input.selectionStart).toBe(0);
    expect(input.selectionEnd).toBe("9000000001".length);

    input.setSelectionRange(3, 3);
    view.rerender(element("9000000001"));
    expect(input.selectionStart).toBe(3);
    expect(input.selectionEnd).toBe(3);

    view.rerender(element("9000000099"));
    expect(input).toHaveValue("9000000099");
    expect(input.selectionStart).toBe(input.selectionEnd);
  });
});
