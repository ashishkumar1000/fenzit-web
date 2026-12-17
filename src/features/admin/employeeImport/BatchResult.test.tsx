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

  // A dev build's rows were deliberately not texted (spec-dev-client-sms-skip).
  // They are neither "sent to all" nor "waiting" — they need their own line.
  test("a dev-client batch never claims every invitation went out", () => {
    const rows = [
      {
        rowNumber: 2,
        name: "Asha Rao",
        status: "created" as const,
        issue: null,
        smsStatus: "skipped_dev_client" as const,
      },
      {
        rowNumber: 3,
        name: "Bhim Sen",
        status: "created" as const,
        issue: null,
        smsStatus: "skipped_dev_client" as const,
      },
    ];
    mount(
      batch({
        inviteMode: "now",
        total: 2,
        created: 2,
        failed: 0,
        skipped: 0,
        rows,
      }),
    );

    expect(screen.queryByText(/Invitation SMS sent to all/)).not.toBeInTheDocument();
    expect(screen.getByText("0 waiting")).toBeInTheDocument();
    expect(screen.getByText("2 skipped (development build)")).toBeInTheDocument();
  });

  test("a mixed batch names how many were skipped, not as sent and not as waiting", () => {
    const rows = [
      {
        rowNumber: 2,
        name: "Asha Rao",
        status: "created" as const,
        issue: null,
        smsStatus: "sent" as const,
      },
      {
        rowNumber: 3,
        name: "Bhim Sen",
        status: "created" as const,
        issue: null,
        smsStatus: "skipped_dev_client" as const,
      },
    ];
    mount(
      batch({
        inviteMode: "now",
        total: 2,
        created: 2,
        failed: 0,
        skipped: 0,
        rows,
      }),
    );

    expect(screen.queryByText(/Invitation SMS sent to all/)).not.toBeInTheDocument();
    expect(screen.getByText("1 sent")).toBeInTheDocument();
    expect(screen.getByText("0 waiting")).toBeInTheDocument();
    expect(screen.getByText("1 skipped (development build)")).toBeInTheDocument();
  });

  test("a not-added row also says why its invitation did not go out", () => {
    mount(
      batch({
        inviteMode: "now",
        total: 1,
        created: 0,
        failed: 1,
        skipped: 0,
        rows: [
          {
            rowNumber: 2,
            name: "Asha Rao",
            status: "failed",
            issue: "Could not save this employee.",
            smsStatus: "failed",
          },
        ],
      }),
    );
    expect(screen.getByText("Could not save this employee.")).toBeInTheDocument();
    expect(screen.getByText("Not sent – Message could not be sent")).toBeInTheDocument();
    expect(screen.getByText(/1 row could not be saved/)).toBeInTheDocument();
  });
});
