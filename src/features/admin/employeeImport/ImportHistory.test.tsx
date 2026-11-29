import { describe, expect, test } from "bun:test";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import type { HistoryPage } from "./employeeImportApi";
import { ImportHistory } from "./ImportHistory";

const initial: HistoryPage = {
  items: [
    {
      batchId: "b-done",
      fileName: "team.xlsx",
      createdByName: "Ashok Rao",
      createdAt: "2026-11-29T13:14:00.000Z",
      status: "done",
      total: 2,
      created: 2,
      failed: 0,
      skipped: 0,
      undoneAt: null,
    },
    {
      batchId: "b-undone",
      fileName: "field.xlsx",
      createdByName: "Priya Reddy",
      createdAt: "2026-11-28T10:30:00.000Z",
      status: "undone",
      total: 4,
      created: 3,
      failed: 0,
      skipped: 1,
      undoneAt: "2026-11-28T11:00:00.000Z",
    },
    {
      batchId: "b-running",
      fileName: "new.xlsx",
      createdByName: "Ashok Rao",
      createdAt: "2026-11-30T09:00:00.000Z",
      status: "running",
      total: 5,
      created: 1,
      failed: 0,
      skipped: 0,
      undoneAt: null,
    },
  ],
  nextCursor: null,
};

function mount(page: HistoryPage = initial) {
  return render(
    <MemoryRouter>
      <ImportHistory token="token" initial={page} />
    </MemoryRouter>,
  );
}

describe("ImportHistory", () => {
  test("counts each status in the chips", () => {
    mount();
    const group = screen.getByRole("group", { name: "Filter imports" });
    expect(within(group).getByRole("button", { name: /All 3/ })).toBeInTheDocument();
    expect(within(group).getByRole("button", { name: /Done 1/ })).toBeInTheDocument();
    expect(within(group).getByRole("button", { name: /Running 1/ })).toBeInTheDocument();
    expect(within(group).getByRole("button", { name: /Undone 1/ })).toBeInTheDocument();
  });

  test("a chip filters the loaded rows and says it only covers them", () => {
    mount();
    fireEvent.click(screen.getByRole("button", { name: /Done 1/ }));
    expect(screen.getByText("team.xlsx")).toBeInTheDocument();
    expect(screen.queryByText("field.xlsx")).not.toBeInTheDocument();
    expect(screen.getByText("Filtering the imports loaded so far.")).toBeInTheDocument();
  });

  test("Undo is offered only for a finished row, and opens its panel in place", () => {
    mount();
    expect(screen.getByRole("button", { name: "Undo" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(screen.getByText(/Removes the 2 employees this import added/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Undo import" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Keep employees" })).toBeInTheDocument();
  });

  test("an undone row keeps its counts and offers the failed-rows download", () => {
    mount();
    expect(screen.getByText("3 added · 1 skipped · 0 failed")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Download failed rows" })).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Undo" })).toHaveLength(1);
  });

  test("a running row opens the batch instead of undoing it", () => {
    mount();
    const link = screen.getByRole("link", { name: "View progress" });
    expect(link).toHaveAttribute("href", "/admin/company/employees/import/b-running");
  });

  test("an empty history is one sentence", () => {
    mount({ items: [], nextCursor: null });
    expect(screen.getByText("No imports yet.")).toBeInTheDocument();
  });
});
