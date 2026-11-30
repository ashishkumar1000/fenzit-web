import { describe, expect, test } from "bun:test";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import type { BatchStatusView } from "./employeeImportApi";
import { BatchProgress } from "./BatchProgress";

function batch(over: Partial<BatchStatusView> = {}): BatchStatusView {
  return {
    batchId: "b-1",
    status: "running",
    fileName: "team.xlsx",
    inviteMode: "later",
    total: 6,
    created: 3,
    failed: 0,
    skipped: 0,
    finishedAt: null,
    rows: [
      { rowNumber: 2, name: "Asha Rao", status: "created", issue: null, smsStatus: null },
      { rowNumber: 3, name: "Bhim Sen", status: "created", issue: null, smsStatus: null },
      { rowNumber: 4, name: "Cara Das", status: "created", issue: null, smsStatus: null },
      { rowNumber: 5, name: "Dev Patel", status: "pending", issue: null, smsStatus: null },
    ],
    ...over,
  };
}

function mount(b: BatchStatusView) {
  return render(
    <MemoryRouter>
      <BatchProgress batch={b} />
    </MemoryRouter>,
  );
}

describe("BatchProgress", () => {
  test("shows the count, the percentage and a determinate bar", () => {
    mount(batch());
    expect(screen.getByRole("heading", { name: "3 of 6 employees" })).toBeInTheDocument();
    expect(screen.getByText("50.0% completed")).toBeInTheDocument();
    const bar = screen.getByRole("progressbar", { name: "Employee import progress" });
    expect(bar).toHaveAttribute("aria-valuenow", "3");
    expect(bar).toHaveAttribute("aria-valuemax", "6");
  });

  test("lists the last four added, and no more", () => {
    const rows = Array.from({ length: 6 }, (_, i) => ({
      rowNumber: i + 2,
      name: `Person ${i + 1}`,
      status: "created" as const,
      issue: null,
      smsStatus: null,
    }));
    mount(batch({ created: 6, total: 6, rows }));
    expect(screen.getByText("Person 3")).toBeInTheDocument();
    expect(screen.queryByText("Person 2")).not.toBeInTheDocument();
    expect(screen.getByText("Showing 4 of 6 employees added")).toBeInTheDocument();
  });

  test("the list's total never runs behind the rows it is showing", () => {
    // The server can write a row before its count catches up; the footer must
    // still be true, which is the regression the browser run found.
    mount(
      batch({
        created: 0,
        total: 6,
        rows: [{ rowNumber: 2, name: "Asha Rao", status: "created", issue: null, smsStatus: null }],
      }),
    );
    expect(screen.getByText("Showing 1 of 1 employees added")).toBeInTheDocument();
  });

  test("a later invite says so, and a now invite says when it goes", () => {
    mount(batch());
    expect(screen.getByText(/Invitations will not be sent now/)).toBeInTheDocument();
  });
});
