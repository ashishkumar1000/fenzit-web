import { afterEach, describe, expect, it, mock } from "bun:test";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Dropdown, type DropdownOption } from "./Dropdown";

afterEach(cleanup);

const REASON = "Only the first admin above them or the owner can change this";
const OPTIONS: DropdownOption[] = [
  { value: "e1", label: "Asha V" },
  { value: "e2", label: "Bunty R", disabled: true, disabledReason: REASON },
  { value: "e3", label: "Chitra D" },
];

function setup(value = "e1") {
  const onChange = mock();
  render(<Dropdown label="Select Employee" options={OPTIONS} value={value} onChange={onChange} />);
  fireEvent.click(screen.getByRole("button", { name: /Select Employee/ }));
  return onChange;
}

const bunty = () => screen.getByRole("option", { name: /Bunty R/ });

describe("Dropdown: a disabled row", () => {
  it("is shown, aria-disabled, and says why", () => {
    setup();
    expect(bunty()).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByText(REASON)).toBeInTheDocument();
    expect(screen.getByRole("option", { name: /Asha V/ })).not.toHaveAttribute("aria-disabled");
  });

  it("is not selectable by click: nothing changes and the popup stays open", () => {
    const onChange = setup();
    fireEvent.click(bunty());
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByRole("listbox")).toBeInTheDocument();
  });

  it("is not selectable by keyboard", () => {
    const onChange = setup();
    const input = screen.getByRole("combobox");
    fireEvent.keyDown(input, { key: "ArrowDown" });
    fireEvent.keyDown(input, { key: "ArrowDown" });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onChange).not.toHaveBeenCalled();
  });

  it("Enter on a lone disabled match does nothing and keeps the popup open", () => {
    const onChange = setup();
    const input = screen.getByRole("combobox");
    fireEvent.change(input, { target: { value: "bunty" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByRole("listbox")).toBeInTheDocument();
  });

  it("a disabled row that is the current value still shows as selected", () => {
    setup("e2");
    expect(bunty()).toHaveAttribute("aria-selected", "true");
    expect(bunty()).toHaveAttribute("aria-disabled", "true");
    expect(bunty().className).toMatch(/optionSelected/);
    expect(screen.getByRole("option", { name: /Asha V/ })).toHaveAttribute(
      "aria-selected",
      "false",
    );
  });

  it("an enabled neighbour still picks", () => {
    const onChange = setup();
    fireEvent.click(screen.getByRole("option", { name: /Chitra D/ }));
    expect(onChange).toHaveBeenCalledWith("e3");
  });

  it("searching for a disabled person still shows them, still blocked", () => {
    const onChange = setup();
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "bunty" } });
    fireEvent.click(bunty());
    expect(onChange).not.toHaveBeenCalled();
  });

  it("an option with no disabled flag never carries aria-disabled", () => {
    render(
      <Dropdown
        label="Pick"
        options={[{ value: "a", label: "Alpha", disabledReason: "ignored" }]}
        value=""
        onChange={() => {}}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: /Pick/ }));
    expect(screen.getByRole("option", { name: /Alpha/ })).not.toHaveAttribute("aria-disabled");
    expect(screen.queryByText("ignored")).toBeNull();
  });
});
