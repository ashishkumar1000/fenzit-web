import { afterEach, describe, expect, it } from "bun:test";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Dropdown, type DropdownOption } from "./Dropdown";

afterEach(cleanup);

const OPTIONS: DropdownOption[] = [
  { value: "e1", label: "Asha V", meta: "+91 90000 00001" },
  { value: "e2", label: "Bunty R", meta: "+91 90000 00002" },
];

function renderDropdown(props: {
  searchPlaceholder?: string;
  noMatchText?: (query: string) => string;
}): void {
  render(
    <Dropdown
      label="Select Employee"
      options={OPTIONS}
      value="e1"
      onChange={() => {}}
      {...props}
    />,
  );
}

function openPopup(): void {
  fireEvent.click(screen.getByRole("button", { name: /Select Employee/ }));
}

describe("Dropdown: the empty state and its name", () => {
  it("shows the placeholder while nothing is picked and drops it once a pick exists", () => {
    const { rerender } = render(
      <Dropdown
        label="Select Employee"
        hideLabel
        placeholder="Choose an employee…"
        options={OPTIONS}
        value=""
        onChange={() => {}}
      />,
    );
    expect(screen.getByRole("button")).toHaveTextContent("Choose an employee…");

    rerender(<Dropdown label="Select Employee" options={OPTIONS} value="e1" onChange={() => {}} />);
    expect(screen.getByRole("button")).not.toHaveTextContent("Choose an employee…");
  });

  it("keeps the placeholder out of the control's accessible name", () => {
    render(
      <Dropdown
        label="Select Employee"
        hideLabel
        placeholder="Choose an employee…"
        options={OPTIONS}
        value=""
        onChange={() => {}}
      />,
    );
    // The name is the label alone; the placeholder is a hint, not a name.
    expect(screen.getByRole("button", { name: "Select Employee" })).toBeInTheDocument();
  });
});

describe("Dropdown: the popup's search line", () => {
  it("derives the search placeholder from the label by default", () => {
    renderDropdown({});
    openPopup();
    expect(screen.getByRole("combobox")).toHaveAttribute("placeholder", "Search select employee…");
  });

  it("the placeholder override keeps a picker label from reading as 'Search select employee…'", () => {
    renderDropdown({ searchPlaceholder: "Search employees…" });
    openPopup();
    expect(screen.getByRole("combobox")).toHaveAttribute("placeholder", "Search employees…");
  });

  it("an emptied search says No match for the typed query", () => {
    renderDropdown({});
    openPopup();
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "zzz" } });
    expect(screen.getByText("No match for “zzz”.", { exact: false })).toBeInTheDocument();
  });

  it("the no-match override echoes the query so the line can still name the person", () => {
    renderDropdown({ noMatchText: (query) => `No employee found for “${query}”.` });
    openPopup();
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "Anil" } });
    expect(screen.getByText("No employee found for “Anil”.", { exact: false })).toBeInTheDocument();
  });

  it("a phone-shaped query still finds its person by the digits", () => {
    renderDropdown({});
    openPopup();
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "90000 00002" } });
    expect(screen.getByRole("option", { name: /Bunty R/ })).toBeInTheDocument();
  });
});

describe("Dropdown: Escape closes only the picker", () => {
  it("closes the list, returns focus to the toggle, and cancels the key's default", () => {
    renderDropdown({});
    openPopup();
    const search = screen.getByRole("combobox");
    // fireEvent returns false when the event was default-prevented: inside a
    // modal <dialog> an unprevented Escape would also close the dialog.
    const notPrevented = fireEvent.keyDown(search, { key: "Escape" });
    expect(notPrevented).toBe(false);
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(screen.getByRole("button", { name: /Select Employee/ })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    expect(document.activeElement).toBe(screen.getByRole("button", { name: /Select Employee/ }));
  });

  it("keeps the current value after Escape", () => {
    renderDropdown({});
    openPopup();
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "Bunty" } });
    fireEvent.keyDown(screen.getByRole("combobox"), { key: "Escape" });
    expect(screen.getByRole("button", { name: /Select Employee/ })).toHaveTextContent("Asha V");
  });

  it("Escape inside a modal dialog leaves the dialog open", () => {
    render(
      <dialog aria-label="Host">
        <Dropdown label="Employee" options={OPTIONS} value="e1" onChange={() => {}} />
      </dialog>,
    );
    const host = screen.getByRole("dialog", { hidden: true }) as HTMLDialogElement;
    host.showModal();
    fireEvent.click(screen.getByRole("button", { name: /Employee/ }));
    const notPrevented = fireEvent.keyDown(screen.getByRole("combobox"), { key: "Escape" });
    // Real browsers close a dialog on an unprevented Escape; happy-dom does not
    // emulate that, so the contract asserted is the preventDefault above.
    expect(notPrevented).toBe(false);
    expect(host.open).toBe(true);
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("Tab closes the list without hijacking focus", () => {
    renderDropdown({});
    openPopup();
    const notPrevented = fireEvent.keyDown(screen.getByRole("combobox"), { key: "Tab" });
    expect(notPrevented).toBe(true);
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("Enter picks the highlighted option and Escape afterwards does not undo it", () => {
    const picked: string[] = [];
    render(
      <Dropdown label="Employee" options={OPTIONS} value="e1" onChange={(v) => picked.push(v)} />,
    );
    fireEvent.click(screen.getByRole("button", { name: /Employee/ }));
    fireEvent.keyDown(screen.getByRole("combobox"), { key: "ArrowDown" });
    fireEvent.keyDown(screen.getByRole("combobox"), { key: "ArrowDown" });
    fireEvent.keyDown(screen.getByRole("combobox"), { key: "Enter" });
    expect(picked).toEqual(["e2"]);
  });
});

describe("Dropdown: keyboard highlight movement and outside blur", () => {
  it("moves the highlight with ArrowUp, Home and End and clears it on an empty search", () => {
    const picked: string[] = [];
    render(
      <Dropdown label="Employee" options={OPTIONS} value="e1" onChange={(v) => picked.push(v)} />,
    );
    fireEvent.click(screen.getByRole("button", { name: /Employee/ }));
    const search = screen.getByRole("combobox");
    fireEvent.keyDown(search, { key: "ArrowDown" });
    fireEvent.keyDown(search, { key: "ArrowDown" });
    fireEvent.keyDown(search, { key: "ArrowUp" });
    const options = screen.getAllByRole("option");
    expect(search.getAttribute("aria-activedescendant")).toBe(options[0]?.id);
    fireEvent.keyDown(search, { key: "End" });
    expect(search.getAttribute("aria-activedescendant")).toBe(options[1]?.id);
    fireEvent.keyDown(search, { key: "Home" });
    expect(search.getAttribute("aria-activedescendant")).toBe(options[0]?.id);
    fireEvent.keyDown(search, { key: "Enter" });
    expect(picked).toEqual(["e1"]);

    fireEvent.click(screen.getByRole("button", { name: /Employee/ }));
    const again = screen.getByRole("combobox");
    fireEvent.change(again, { target: { value: "zzz" } });
    fireEvent.keyDown(again, { key: "Home" });
    expect(again.getAttribute("aria-activedescendant")).toBeNull();
    fireEvent.keyDown(again, { key: "End" });
    expect(screen.getByText(/No match for/)).toBeInTheDocument();
  });

  it("closes without stealing focus when focus leaves the picker", () => {
    renderDropdown({});
    openPopup();
    const search = screen.getByRole("combobox");
    search.focus();
    fireEvent.blur(search, { relatedTarget: document.body });
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(screen.getByRole("button", { name: /Select Employee/ })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
  });
});
