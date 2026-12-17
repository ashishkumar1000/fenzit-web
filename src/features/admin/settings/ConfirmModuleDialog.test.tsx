import { afterEach, beforeEach, describe, expect, it, mock } from "bun:test";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { ConfirmModuleDialog } from "./ConfirmModuleDialog";
import type { ModuleChangeCopy } from "./settingsCopy";

// happy-dom has no modal dialog stack; the component only needs showModal to exist.
const originalShowModal = HTMLDialogElement.prototype.showModal;

beforeEach(() => {
  HTMLDialogElement.prototype.showModal = function showModal() {
    this.setAttribute("open", "");
  };
});
afterEach(() => {
  HTMLDialogElement.prototype.showModal = originalShowModal;
});

const OFF_COPY = {
  title: "Turn off Payslips for everyone?",
  body: "The Payslips option will disappear. Employees will not be able to view or download payslips.",
  note: "2 people have a separate setting, so they can keep their own setting.",
  confirmLabel: "Turn off Payslips",
  direction: "off",
} satisfies ModuleChangeCopy;

const ON_COPY: ModuleChangeCopy = {
  ...OFF_COPY,
  title: "Turn on Payslips for everyone?",
  body: "The Payslips option will appear again. Employees can view and download payslips.",
  note: null,
  confirmLabel: "Turn on Payslips",
  direction: "on",
};

function mount(copy: ModuleChangeCopy = OFF_COPY, options: { busy?: boolean } = {}) {
  const onCancel = mock(() => {});
  const onConfirm = mock(() => {});
  render(
    <ConfirmModuleDialog
      copy={copy}
      busy={options.busy}
      onCancel={onCancel}
      onConfirm={onConfirm}
    />,
  );
  return {
    onCancel,
    onConfirm,
    dialog: screen.getByRole("dialog") as HTMLDialogElement,
  };
}

function dialogDescription(dialog: HTMLElement): string {
  return dialog.getAttribute("aria-describedby") ?? "";
}

describe("ConfirmModuleDialog: content and accessible wiring", () => {
  it("names the title and describes the body plus the note when one is present", () => {
    const { dialog } = mount();
    expect(dialog.open).toBe(true);

    const titleId = dialog.getAttribute("aria-labelledby") ?? "";
    expect(document.getElementById(titleId)?.textContent).toBe(OFF_COPY.title);
    const describedBy = dialogDescription(dialog).split(" ");
    expect(describedBy).toHaveLength(2);
    expect(document.getElementById(describedBy[0] ?? "")?.textContent).toBe(OFF_COPY.body);
    expect(document.getElementById(describedBy[1] ?? "")?.textContent).toBe(OFF_COPY.note);

    expect(screen.getByRole("heading", { name: OFF_COPY.title })).toBeInTheDocument();
    expect(screen.getByText(OFF_COPY.body)).toBeInTheDocument();
    expect(screen.getByText(OFF_COPY.note ?? "")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: OFF_COPY.confirmLabel })).toBeInTheDocument();
  });

  it("leaves the note out of the description when there is none", () => {
    const { dialog } = mount(ON_COPY);

    const describedBy = dialogDescription(dialog).split(" ");
    expect(describedBy).toHaveLength(1);
    expect(document.getElementById(describedBy[0] ?? "")?.textContent).toBe(ON_COPY.body);
    expect(screen.queryByText(OFF_COPY.note ?? "")).toBeNull();
  });

  it("keeps the direction icon decorative for both on and off confirmations", () => {
    const { dialog } = mount(OFF_COPY);
    const offChip = dialog.querySelector('span[aria-hidden="true"]');
    expect(offChip).not.toBeNull();
    expect(offChip?.textContent).toBe("");

    cleanup();
    mount(ON_COPY);
    const onDialog = screen.getByRole("dialog") as HTMLElement;
    expect(onDialog.querySelector('span[aria-hidden="true"]')?.textContent).toBe("");
  });
});

describe("ConfirmModuleDialog: cancel, confirm and backdrop", () => {
  it("focuses Cancel first and closes as a cancel on a plain cancel answer", () => {
    const { dialog, onCancel, onConfirm } = mount();
    const cancel = screen.getByRole("button", { name: "Cancel" });
    expect(document.activeElement).toBe(cancel);

    dialog.returnValue = "";
    dialog.close();

    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();
    expect(dialog.open).toBe(false);
  });

  it("runs onConfirm only when the confirm button closed the dialog", () => {
    const { dialog, onCancel, onConfirm } = mount(OFF_COPY);

    fireEvent.click(screen.getByRole("button", { name: OFF_COPY.confirmLabel }));

    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onCancel).not.toHaveBeenCalled();
    expect(dialog.open).toBe(false);
  });

  it("runs onCancel from the Cancel button", () => {
    const { onCancel, onConfirm } = mount();

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("closes a genuine backdrop click, but not a click inside the panel", () => {
    const { dialog, onCancel } = mount();
    const body = screen.getByText(OFF_COPY.body);

    fireEvent.click(body);
    expect(dialog.open).toBe(true);
    expect(onCancel).not.toHaveBeenCalled();

    fireEvent.click(dialog);
    expect(dialog.open).toBe(false);
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("decides once even if a late close event arrives after an answer", () => {
    const { dialog, onCancel, onConfirm } = mount();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onCancel).toHaveBeenCalledTimes(1);

    dialog.dispatchEvent(new Event("close"));
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("marks the confirm button busy with aria-busy while a save is in flight", () => {
    mount(ON_COPY, { busy: true });
    const confirm = screen.getByRole("button", { name: ON_COPY.confirmLabel });
    expect(confirm).toHaveAttribute("aria-busy", "true");

    cleanup();
    mount(OFF_COPY, { busy: false });
    const idle = screen.getByRole("button", { name: OFF_COPY.confirmLabel });
    expect(idle).not.toHaveAttribute("aria-busy");
  });
});
