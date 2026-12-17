import { describe, expect, it } from "bun:test";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { ImportSummaryBar } from "./ImportSummaryBar";
import type { ReviewFilter } from "./importReducer";

// The review card's header: the row count, the four filter chips with their
// own counts, and the inline removed/restored line that replaces a toast.

const COUNTS = { total: 3, ready: 1, warning: 1, error: 1 };

function mount(over: Partial<Parameters<typeof ImportSummaryBar>[0]> = {}) {
  const filters: ReviewFilter[] = [];
  let undos = 0;
  render(
    <ImportSummaryBar
      counts={COUNTS}
      checking={false}
      filter="all"
      onFilter={(filter) => filters.push(filter)}
      removed={false}
      removedRow={null}
      restoredRow={null}
      onUndoRemove={() => {
        undos += 1;
      }}
      {...over}
    />,
  );
  return { filters, undos: () => undos };
}

describe("ImportSummaryBar: counts and filters", () => {
  it("shows the row count against the 500 cap and each chip's own count", () => {
    mount();
    expect(screen.getByText("3 of 500")).toBeInTheDocument();
    const group = screen.getByRole("group", { name: "Filter employees" });
    expect(within(group).getByRole("button", { name: "All 3" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(within(group).getByRole("button", { name: "Errors 1" })).toBeInTheDocument();
    expect(within(group).getByRole("button", { name: "Needs checking 1" })).toBeInTheDocument();
    expect(within(group).getByRole("button", { name: "Ready 1" })).toBeInTheDocument();
  });

  it("never prints a cap lower than the row count", () => {
    mount({ counts: { total: 600, ready: 600, warning: 0, error: 0 } });
    expect(screen.getByText("600 of 600")).toBeInTheDocument();
  });

  it("hands every chip click to the page and marks the active filter", () => {
    const { filters } = mount({ filter: "errors" });
    const group = screen.getByRole("group", { name: "Filter employees" });
    expect(within(group).getByRole("button", { name: "Errors 1" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    fireEvent.click(within(group).getByRole("button", { name: "All 3" }));
    fireEvent.click(within(group).getByRole("button", { name: "Needs checking 1" }));
    fireEvent.click(within(group).getByRole("button", { name: "Ready 1" }));
    expect(filters).toEqual(["all", "warnings", "ready"]);
  });

  it("says Checking and shows no chip counts while a check is pending or has no counts", () => {
    mount({ checking: true });
    expect(screen.getByText("Checking…")).toBeInTheDocument();
    const group = screen.getByRole("group", { name: "Filter employees" });
    expect(within(group).getByRole("button", { name: "All" })).toBeInTheDocument();
    expect(within(group).queryByText("3")).toBeNull();

    cleanup();
    mount({ counts: null });
    expect(screen.getByText("Checking…")).toBeInTheDocument();
  });
});

describe("ImportSummaryBar: removed and restored lines", () => {
  it("names the removed row and hands Undo to the page", () => {
    const { undos } = mount({ removed: true, removedRow: 4 });
    expect(screen.getByText(/Employee in row 4 removed\./)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(undos()).toBe(1);
  });

  it("names the restored row without offering Undo again", () => {
    mount({ restoredRow: 4 });
    expect(screen.getByText("Employee in row 4 restored.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
  });

  it("prefers the active removal line over a stale restored row", () => {
    mount({ removed: true, removedRow: 5, restoredRow: 4 });
    expect(screen.getByText(/Employee in row 5 removed\./)).toBeInTheDocument();
    expect(screen.queryByText(/Employee in row 4 restored\./)).toBeNull();
  });
});
