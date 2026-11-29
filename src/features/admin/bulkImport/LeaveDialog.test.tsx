import { afterEach, describe, expect, it, mock } from "bun:test";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { LeaveDialog } from "./LeaveDialog";

afterEach(cleanup);

/** The dialog the component opened, as the browser exposes it. */
function openDialog(): HTMLDialogElement {
  return screen.getByRole("alertdialog") as HTMLDialogElement;
}

describe("LeaveDialog", () => {
  it("is a modal dialog opened in the top layer, with Stay focused", () => {
    render(<LeaveDialog onStay={() => {}} onLeave={() => {}} />);
    const dialog = openDialog();
    expect(dialog.tagName).toBe("DIALOG");
    expect(dialog.open).toBe(true);
    // Escape and the backdrop must default to the safe answer, so focus does.
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Stay on this page" }));
  });

  it("stays when the owner chooses to stay", () => {
    const onStay = mock(() => {});
    const onLeave = mock(() => {});
    render(<LeaveDialog onStay={onStay} onLeave={onLeave} />);
    fireEvent.click(screen.getByRole("button", { name: "Stay on this page" }));
    expect(onStay).toHaveBeenCalledTimes(1);
    expect(onLeave).not.toHaveBeenCalled();
  });

  it("leaves only when the owner chooses to lose the changes", () => {
    const onStay = mock(() => {});
    const onLeave = mock(() => {});
    render(<LeaveDialog onStay={onStay} onLeave={onLeave} />);
    fireEvent.click(screen.getByRole("button", { name: "Leave and lose changes" }));
    expect(onLeave).toHaveBeenCalledTimes(1);
    expect(onStay).not.toHaveBeenCalled();
  });

  it("turns Escape into Stay rather than a silent leave", () => {
    const onStay = mock(() => {});
    const onLeave = mock(() => {});
    render(<LeaveDialog onStay={onStay} onLeave={onLeave} />);
    const cancelled = fireEvent(openDialog(), new Event("cancel", { cancelable: true }));
    // The browser's default (close the dialog) is prevented, so the blocker
    // is reset by the component's own answer.
    expect(cancelled).toBe(false);
    expect(onStay).toHaveBeenCalledTimes(1);
    expect(onLeave).not.toHaveBeenCalled();
  });

  it("turns a backdrop click into Stay, but ignores clicks on its own panel", () => {
    const onStay = mock(() => {});
    const onLeave = mock(() => {});
    render(<LeaveDialog onStay={onStay} onLeave={onLeave} />);
    fireEvent.click(screen.getByText(/Your sheet is not imported yet/));
    expect(onStay).not.toHaveBeenCalled();
    fireEvent.click(openDialog());
    expect(onStay).toHaveBeenCalledTimes(1);
    expect(onLeave).not.toHaveBeenCalled();
  });
});
