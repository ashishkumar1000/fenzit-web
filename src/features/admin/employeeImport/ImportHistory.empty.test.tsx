import { describe, expect, it } from "bun:test";
import { fireEvent, render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import type { ReactElement } from "react";
import type { HistoryItem, HistoryPage } from "./employeeImportApi";
import { ImportHistory } from "./ImportHistory";

/** The rows link to the batch page, so they render inside a router. */
function renderHistory(page: HistoryPage) {
  const router = createMemoryRouter([{ path: "/", element: <History /> }], {
    initialEntries: ["/"],
  });
  return render(<RouterProvider router={router} />);

  function History(): ReactElement {
    return <ImportHistory token="t" initial={page} />;
  }
}

const EMPTY_TITLE = "You have not added any employees using Excel yet.";
const EMPTY_GUIDANCE = "Import a sheet above and every import you run will be listed here.";

const item: HistoryItem = {
  batchId: "b-1",
  fileName: "team.xlsx",
  createdByName: "Asha V",
  createdAt: "2026-11-20T10:00:00.000Z",
  status: "done",
  total: 3,
  created: 3,
  failed: 0,
  skipped: 0,
  undoneAt: null,
};

describe("Previous imports: first run", () => {
  it("draws the setup state when no import has ever run", () => {
    renderHistory({ items: [], nextCursor: null });
    expect(screen.getByText(EMPTY_TITLE)).toBeInTheDocument();
    expect(screen.getByText(EMPTY_GUIDANCE)).toBeInTheDocument();
  });

  it("keeps the section's own heading above it", () => {
    renderHistory({ items: [], nextCursor: null });
    expect(screen.getByRole("heading", { name: "Previous imports" })).toBeInTheDocument();
  });

  it("offers no filter chips over an empty history — nothing to filter", () => {
    renderHistory({ items: [], nextCursor: null });
    expect(screen.queryByRole("group", { name: "Filter import history" })).toBeNull();
  });

  it("shows the rows, and no setup block, once an import exists", () => {
    renderHistory({ items: [item], nextCursor: null });
    expect(screen.getByText("team.xlsx")).toBeInTheDocument();
    expect(screen.queryByText(EMPTY_TITLE)).toBeNull();
  });

  it("a filter that matches nothing stays one line of text, not a drawing", () => {
    renderHistory({ items: [item], nextCursor: null });
    // The row is "Completed", so the "In progress" chip has nothing to show.
    fireEvent.click(screen.getByRole("button", { name: /In progress/ }));
    expect(screen.getByText("No imports found in the records loaded so far.")).toBeInTheDocument();
    expect(screen.queryByText(EMPTY_TITLE)).toBeNull();
  });
});
