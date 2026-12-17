import { afterEach, describe, expect, it, mock } from "bun:test";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { SaveBar } from "./SaveBar";

afterEach(cleanup);

describe("SaveBar", () => {
  it("shows the quiet saved state with both actions disabled", () => {
    render(<SaveBar dirty={false} saving={false} errorCount={0} onDiscard={mock(() => {})} />);

    expect(screen.getByRole("status")).toHaveTextContent("All changes saved");
    expect(screen.getByRole("button", { name: "Discard" })).toBeDisabled();
    const save = screen.getByRole("button", { name: "Save changes" });
    expect(save).toBeDisabled();
    expect(save).toHaveAttribute("type", "submit");
    expect(save).toHaveAttribute("aria-describedby", "config-save-status");
  });

  it("enables both actions when there are unsaved changes and calls discard", () => {
    const onDiscard = mock(() => {});
    render(<SaveBar dirty saving={false} errorCount={0} onDiscard={onDiscard} />);

    expect(screen.getByRole("status")).toHaveTextContent("You have unsaved changes");
    const discard = screen.getByRole("button", { name: "Discard" });
    expect(discard).toBeEnabled();
    expect(screen.getByRole("button", { name: "Save changes" })).toBeEnabled();

    fireEvent.click(discard);
    expect(onDiscard).toHaveBeenCalledTimes(1);
  });

  it("says how many fields need a fix, using singular and plural copy", () => {
    const { rerender } = render(
      <SaveBar dirty saving={false} errorCount={1} onDiscard={mock(() => {})} />,
    );

    expect(screen.getByRole("status")).toHaveTextContent("1 field needs a fix before saving");

    rerender(<SaveBar dirty saving={false} errorCount={3} onDiscard={mock(() => {})} />);
    expect(screen.getByRole("status")).toHaveTextContent("3 fields need a fix before saving");
  });

  it("reports the saving state first and locks both actions until the save finishes", () => {
    render(<SaveBar dirty saving errorCount={2} onDiscard={mock(() => {})} />);

    expect(screen.getByRole("status")).toHaveTextContent("Saving your changes…");
    expect(screen.getByRole("button", { name: "Discard" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Saving…" })).toBeDisabled();
  });

  it("keeps the saved state when only the field error count is set", () => {
    render(<SaveBar dirty={false} saving={false} errorCount={2} onDiscard={mock(() => {})} />);

    expect(screen.getByRole("status")).toHaveTextContent("2 fields need a fix before saving");
    expect(screen.getByRole("button", { name: "Save changes" })).toBeDisabled();
  });
});
