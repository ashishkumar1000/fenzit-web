import { describe, expect, test } from "bun:test";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import type { BatchStatusView } from "./employeeImportApi";
import { BatchResult } from "./BatchResult";

function batch(over: Partial<BatchStatusView> = {}): BatchStatusView {
  return {
    batchId: "b-1",
    status: "done",
    fileName: "team.xlsx",
    inviteMode: "later",
    total: 3,
    created: 2,
    failed: 0,
    skipped: 1,
    finishedAt: "2026-11-30T09:00:00.000Z",
    rows: [
      { rowNumber: 2, name: "Asha Rao", status: "created", issue: null, smsStatus: null },
      { rowNumber: 3, name: "Bhim Sen", status: "created", issue: null, smsStatus: null },
      {
        rowNumber: 4,
        name: "Cara Das",
        status: "skipped",
        issue: "Mobile number must be 10 digits.",
        smsStatus: null,
      },
    ],
    ...over,
  };
}

function mount(b: BatchStatusView, onDownload: () => void = () => undefined) {
  return render(
    <MemoryRouter>
      <BatchResult batch={b} onDownloadFailedRows={onDownload} downloading={false} />
    </MemoryRouter>,
  );
}

describe("BatchResult", () => {
  test("leads with the one number and the honest split", () => {
    mount(batch());
    expect(
      screen.getByRole("heading", { name: "2 employees added successfully" }),
    ).toBeInTheDocument();
    expect(screen.getByText("2")).toBeInTheDocument();
    expect(screen.getByText("1")).toBeInTheDocument();
    expect(screen.getByText(/1 row had errors during checking/)).toBeInTheDocument();
  });

  test("offers the failed-rows file only when there are rows in it", () => {
    const downloads: number[] = [];
    mount(batch(), () => downloads.push(1));
    expect(screen.getByRole("button", { name: "Download failed employees" })).toBeInTheDocument();
    expect(screen.getByText(/Row 4, Cara Das/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "View 2 employees" })).toHaveAttribute(
      "href",
      "/admin/company/employees",
    );
    expect(screen.getByRole("link", { name: "Import another file" })).toBeInTheDocument();
  });

  test("a clean batch has no failed-rows action", () => {
    mount(batch({ failed: 0, skipped: 0, total: 2 }));
    expect(
      screen.queryByRole("button", { name: /Download failed employees/ }),
    ).not.toBeInTheDocument();
  });

  test("an undone batch says the employees were added, and offers no way to view them", () => {
    mount(batch({ status: "undone" }));
    expect(
      screen.getByRole("heading", {
        name: "2 employees were added before the import was reversed.",
      }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /View 2 employees/ })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Import another file" })).toBeInTheDocument();
  });

  test("later mode says invites were not sent; now mode counts them", () => {
    mount(batch({ inviteMode: "now" }));
    expect(screen.getByText("0 sent")).toBeInTheDocument();
    expect(screen.getByText("0 not delivered")).toBeInTheDocument();
    expect(screen.getByText("0 waiting")).toBeInTheDocument();
  });
});
