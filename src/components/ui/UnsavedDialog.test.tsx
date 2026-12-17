import { describe, expect, it, mock } from "bun:test";
import { fireEvent, render, screen } from "@testing-library/react";
import { UnsavedDialog } from "./UnsavedDialog";

describe("UnsavedDialog", () => {
  it("asks Escape to stay and calls the stay handler without closing", () => {
    const onStay = mock(() => {});
    const onLeave = mock(() => {});
    render(<UnsavedDialog onStay={onStay} onLeave={onLeave} />);
    const dialog = screen.getByRole("dialog");
    const cancel = new Event("cancel", { cancelable: true });
    fireEvent(dialog, cancel);

    expect(cancel.defaultPrevented).toBe(true);
    expect(onStay).toHaveBeenCalledTimes(1);
    expect(onLeave).not.toHaveBeenCalled();
  });

  it("wires the default labels to their own handlers", () => {
    const onStay = mock(() => {});
    const onLeave = mock(() => {});
    render(<UnsavedDialog onStay={onStay} onLeave={onLeave} />);

    fireEvent.click(screen.getByRole("button", { name: "Leave and lose changes" }));
    fireEvent.click(screen.getByRole("button", { name: "Stay and keep editing" }));
    expect(onLeave).toHaveBeenCalledTimes(1);
    expect(onStay).toHaveBeenCalledTimes(1);
  });
});
