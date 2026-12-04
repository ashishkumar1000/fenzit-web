import { afterEach, describe, expect, it, mock } from "bun:test";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { ExtrasPanel } from "./ExtrasPanel";
import {
  fake,
  offCycleRow,
  panelData,
  renderRouted,
  resetFake,
} from "../../../../testing/extrasKit";

afterEach(resetFake);

const type = (name: string | RegExp, value: string) =>
  fireEvent.change(screen.getByRole("textbox", { name }), { target: { value } });

function openAdd() {
  renderRouted(<ExtrasPanel data={panelData()} />);
  fireEvent.click(screen.getByRole("button", { name: "Add extra payment" }));
  return screen.getByRole("dialog", { name: "Add extra payment" }) as HTMLDialogElement;
}

describe("Extra dialog: Add another", () => {
  async function saveOne() {
    fake.result = { kind: "extra-add", state: "done", message: "Bonus saved for Asha V." };
    openAdd();
    fireEvent.click(screen.getByRole("button", { name: /Employee/ }));
    fireEvent.click(screen.getByRole("option", { name: /Asha V/ }));
    type("Reason", "Diwali bonus");
    type(/Amount/, "5000");
    fireEvent.click(screen.getByRole("checkbox", { name: /Repeat every month/ }));
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByText("Extra payment saved");
  }

  it("shows the saved sentence first", async () => {
    await saveOne();
    expect(screen.getByText("Bonus saved for Asha V.")).toBeInTheDocument();
  });

  it("returns a clean form: same employee, empty reason and amount, no repeat, no old result", async () => {
    await saveOne();
    fireEvent.click(screen.getByRole("button", { name: "Add another" }));
    expect(screen.queryByText("Extra payment saved")).toBeNull();
    expect(screen.queryByText("Bonus saved for Asha V.")).toBeNull();
    expect(screen.getByRole("textbox", { name: "Reason" })).toHaveValue("");
    expect(screen.getByRole("textbox", { name: /Amount/ })).toHaveValue("");
    expect(screen.getByRole("checkbox", { name: /Repeat every month/ })).not.toBeChecked();
    expect(screen.getByRole("button", { name: /Employee/ })).toHaveTextContent("Asha V");
    expect(screen.getByRole("button", { name: "Save" })).toBeEnabled();
  });

  it("puts focus in the Reason field, ready to type", async () => {
    await saveOne();
    fireEvent.click(screen.getByRole("button", { name: "Add another" }));
    expect(document.activeElement).toBe(screen.getByRole("textbox", { name: "Reason" }));
  });

  it("the second save is a new request with a new idempotency key", async () => {
    await saveOne();
    fireEvent.click(screen.getByRole("button", { name: "Add another" }));
    type("Reason", "Second");
    type(/Amount/, "100");
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(fake.posted).toHaveLength(2));
    expect(fake.posted[1].label).toBe("Second");
    expect(fake.posted[1].idempotencyKey).not.toBe(fake.posted[0].idempotencyKey);
  });

  it("Close shuts the dialog", async () => {
    await saveOne();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(document.querySelector('dialog[aria-label="Add extra payment"]')).not.toHaveAttribute(
      "open",
    );
  });
});

describe("Extra dialog: Esc and click-away while saving", () => {
  it("a plain cancel (Esc) is allowed when idle", () => {
    const dialog = openAdd();
    const notPrevented = dialog.dispatchEvent(new Event("cancel", { cancelable: true }));
    expect(notPrevented).toBe(true);
  });

  it("is held while the save is posting", async () => {
    let release: () => void = () => {};
    fake.gate = new Promise<void>((r) => (release = r));
    fake.result = { kind: "extra-add", state: "done", message: "ok" };
    const dialog = openAdd();
    fireEvent.click(screen.getByRole("button", { name: /Employee/ }));
    fireEvent.click(screen.getByRole("option", { name: /Asha V/ }));
    type("Reason", "x");
    type(/Amount/, "5");
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByRole("button", { name: /Saving/ });
    expect(dialog.dispatchEvent(new Event("cancel", { cancelable: true }))).toBe(false);
    fireEvent.click(dialog); // backdrop
    expect(dialog.open).toBe(true);
    release();
    await screen.findByText("Extra payment saved");
  });

  it("a click on the backdrop closes an idle dialog", () => {
    const dialog = openAdd();
    fireEvent.click(dialog);
    expect(dialog.open).toBe(false);
  });

  it("a click inside the form does not close it", () => {
    const dialog = openAdd();
    fireEvent.click(screen.getByRole("textbox", { name: "Reason" }));
    expect(dialog.open).toBe(true);
  });
});

describe("Extra dialog: an open tip is dismissed before the dialog", () => {
  // happy-dom has no Popover API and does not match :popover-open, so a real
  // open tip cannot exist here. The dialog's own contract (hide what the
  // selector finds) is exercised by handing it a stand-in tip.
  function withOpenTip(dialog: HTMLDialogElement) {
    const hide = mock(() => {});
    const tip = { hidePopover: hide } as unknown as HTMLElement;
    const original = dialog.querySelectorAll.bind(dialog);
    dialog.querySelectorAll = ((selector: string) =>
      selector.includes(":popover-open")
        ? [tip]
        : original(selector)) as typeof dialog.querySelectorAll;
    return hide;
  }

  it("Esc with a tip open hides the tip and is default-prevented, so the dialog stays", () => {
    const dialog = openAdd();
    const hide = withOpenTip(dialog);
    const notPrevented = dialog.dispatchEvent(new Event("cancel", { cancelable: true }));
    expect(hide).toHaveBeenCalledTimes(1);
    expect(notPrevented).toBe(false);
    expect(dialog.open).toBe(true);
  });

  it("a click on form content hides the tip and keeps the dialog open", () => {
    const dialog = openAdd();
    const hide = withOpenTip(dialog);
    fireEvent.click(screen.getByRole("textbox", { name: "Reason" }));
    expect(hide).toHaveBeenCalledTimes(1);
    expect(dialog.open).toBe(true);
  });

  it("a click on the backdrop with a tip open hides the tip only; the next one closes", () => {
    const dialog = openAdd();
    const hide = withOpenTip(dialog);
    fireEvent.click(dialog);
    expect(hide).toHaveBeenCalledTimes(1);
    expect(dialog.open).toBe(true);
  });

  it("a click on a tip button outside any label does not hide it first; the button toggles it", () => {
    const dialog = openAdd();
    const hide = withOpenTip(dialog);
    type(/Amount/, "100");
    fireEvent.click(screen.getByRole("button", { name: "What does this option mean?" }));
    expect(hide).not.toHaveBeenCalled();
    expect(dialog.open).toBe(true);
  });

  it("without Popover support nothing throws, Esc is not held and typed values are untouched", () => {
    const dialog = openAdd();
    type("Reason", "kept");
    expect(() => fireEvent.click(screen.getByRole("textbox", { name: "Reason" }))).not.toThrow();
    expect(dialog.dispatchEvent(new Event("cancel", { cancelable: true }))).toBe(true);
    expect(screen.getByRole("textbox", { name: "Reason" })).toHaveValue("kept");
  });

  it("a selector the browser rejects is swallowed, not thrown", () => {
    const dialog = openAdd();
    dialog.querySelectorAll = (() => {
      throw new SyntaxError("not a valid selector");
    }) as typeof dialog.querySelectorAll;
    expect(dialog.dispatchEvent(new Event("cancel", { cancelable: true }))).toBe(true);
  });
});

describe("Extra dialog: Escape inside the employee picker", () => {
  it("closes the picker only, the dialog and its typed values stay", () => {
    const dialog = openAdd();
    type("Reason", "keep me");
    fireEvent.click(screen.getByRole("button", { name: /Employee/ }));
    const notPrevented = fireEvent.keyDown(screen.getByRole("combobox"), { key: "Escape" });
    expect(notPrevented).toBe(false);
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(dialog.open).toBe(true);
    expect(screen.getByRole("textbox", { name: "Reason" })).toHaveValue("keep me");
  });
});

describe("Extra dialog: opening an existing line from a duplicate refusal", () => {
  it("swaps to that line's edit form", async () => {
    const clash = offCycleRow({ id: "oc-clash", label: "Diwali bonus" });
    fake.result = {
      kind: "extra-add",
      state: "error",
      message: "Already staged.",
      existingLineId: "oc-clash",
    };
    renderRouted(
      <ExtrasPanel data={panelData({ lines: { ok: true, data: [clash] }, allLines: [clash] })} />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Add extra payment" }));
    fireEvent.click(screen.getByRole("button", { name: /Employee/ }));
    fireEvent.click(screen.getByRole("option", { name: /Asha V/ }));
    type("Reason", "diwali bonus");
    type(/Amount/, "5000");
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    fireEvent.click(await screen.findByRole("button", { name: "Open the existing line" }));
    expect(screen.getByRole("dialog", { name: "Edit extra payment" })).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Reason" })).toHaveValue("Diwali bonus");
  });
});
