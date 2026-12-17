import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { ConfirmImportDialog } from "./ConfirmImportDialog";
import type { InviteMode } from "./employeeImportApi";

// happy-dom has no modal dialog stack; the component only needs showModal to exist.
const originalShowModal = HTMLDialogElement.prototype.showModal;

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function showModal() {
    this.setAttribute("open", "");
  };
});

afterAll(() => {
  HTMLDialogElement.prototype.showModal = originalShowModal;
});

function mount(onConfirm: (mode: InviteMode) => void = () => undefined) {
  function Harness() {
    const [mode, setMode] = useState<InviteMode>("now");
    return (
      <ConfirmImportDialog
        importCount={7}
        skippedCount={3}
        busy={false}
        mode={mode}
        onMode={setMode}
        onConfirm={onConfirm}
        onCancel={() => undefined}
      />
    );
  }
  render(<Harness />);
}

describe("ConfirmImportDialog", () => {
  test("states what will happen and preselects Send now", () => {
    mount();
    expect(screen.getByText(/3 rows have errors and will be skipped/)).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: /Send now/ })).toBeChecked();
    expect(screen.getByText("Recommended")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add 7 employees" })).toBeInTheDocument();
  });

  test("Send later is a real choice and is passed through", () => {
    const modes: string[] = [];
    mount((mode) => modes.push(mode));
    fireEvent.click(screen.getByRole("radio", { name: /Send later/ }));
    fireEvent.click(screen.getByRole("button", { name: "Add 7 employees" }));
    expect(modes).toEqual(["later"]);
  });

  test("one click is one request while it is busy", () => {
    render(
      <ConfirmImportDialog
        importCount={2}
        skippedCount={0}
        busy
        mode="now"
        onMode={() => undefined}
        onConfirm={() => undefined}
        onCancel={() => undefined}
      />,
    );
    expect(screen.getByRole("button", { name: "Starting…" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
    expect(screen.getByRole("radio", { name: /Send now/ })).toBeDisabled();
    expect(screen.getByRole("radio", { name: /Send later/ })).toBeDisabled();
  });

  test("Escape cancels only while the request is not in flight", () => {
    let cancels = 0;
    const props = {
      importCount: 1,
      skippedCount: 0,
      mode: "now" as const,
      onMode: () => undefined,
      onConfirm: () => undefined,
      onCancel: () => {
        cancels += 1;
      },
    };
    const view = render(<ConfirmImportDialog {...props} busy={false} />);
    const dialog = screen.getByRole("dialog");
    const event = new Event("cancel", { cancelable: true });
    fireEvent(dialog, event);
    expect(event.defaultPrevented).toBe(true);
    expect(cancels).toBe(1);

    view.rerender(<ConfirmImportDialog {...props} busy />);
    const busyEvent = new Event("cancel", { cancelable: true });
    fireEvent(screen.getByRole("dialog"), busyEvent);
    expect(busyEvent.defaultPrevented).toBe(true);
    expect(cancels).toBe(1);
  });

  test("a sheet with no skipped rows says all employees will be added and uses the singular", () => {
    render(
      <ConfirmImportDialog
        importCount={1}
        skippedCount={0}
        busy={false}
        mode="now"
        onMode={() => undefined}
        onConfirm={() => undefined}
        onCancel={() => undefined}
      />,
    );
    expect(screen.getByRole("heading", { name: "Add 1 employee?" })).toBeInTheDocument();
    expect(screen.getByText("All employees will be added to your company.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add 1 employee" })).toBeInTheDocument();
  });
});
