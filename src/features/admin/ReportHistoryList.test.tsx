import { afterEach, describe, expect, it } from "bun:test";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { ReportHistoryList } from "./ReportHistoryList";
import type { Slice } from "./slice";
import type { ReportHistoryRow } from "./jobExportApi";

// The report card's history list. Its failed read is the one dead end: the
// rows cannot be listed, so the list says so, offers its retry, and draws the
// console's section scene — small, because this sits inside a card that is
// already dense.

afterEach(cleanup);

function rows(): ReportHistoryRow[] {
  return [];
}

function row(overrides: Partial<ReportHistoryRow> = {}): ReportHistoryRow {
  return {
    id: "r-1",
    reportType: "attendance_report",
    range: { startDate: "2026-10-16", endDate: "2026-11-14" },
    technicianCount: null,
    officeCount: null,
    status: "ready",
    errorCode: null,
    createdAt: "2026-11-14T09:30:00Z",
    completedAt: null,
    ...overrides,
  };
}

function renderList(history: Slice<ReportHistoryRow[]>, onRetryHistory = () => {}) {
  return render(
    <ReportHistoryList
      history={history}
      reportType="attendance_report"
      busyId={null}
      busyKind={null}
      error={null}
      onDownload={() => {}}
      onRetry={() => {}}
      onRetryHistory={onRetryHistory}
    />,
  );
}

describe("ReportHistoryList: history heading", () => {
  it("renders the history title as an h3 beneath the card's h2", () => {
    renderList({ ok: true, data: rows() });
    const heading = screen.getByRole("heading", {
      level: 3,
      name: "Previous Attendance Reports",
    });
    expect(heading).toBeInTheDocument();
  });
});

describe("ReportHistoryList: a failed read", () => {
  it("keeps the sentence and an enabled retry", () => {
    let retried = 0;
    renderList({ ok: false }, () => {
      retried += 1;
    });

    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("We could not load your report history.");
    const retry = screen.getByRole("button", { name: "Try Again" });
    expect(retry).toBeEnabled();
    fireEvent.click(retry);
    expect(retried).toBe(1);
  });

  it("disables its retry and says it is trying while the read reruns", () => {
    let retried = 0;
    renderList({ ok: false }, () => {
      retried += 1;
    });

    fireEvent.click(screen.getByRole("button", { name: "Try Again" }));
    expect(retried).toBe(1);
    // A second press while the first is still out would re-render identical
    // text with no cue; the pending state says the read is running.
    const busy = screen.getByRole("button", { name: "Trying…" });
    expect(busy).toBeDisabled();
    expect(busy).toHaveAttribute("aria-busy", "true");
    expect(screen.getByRole("alert")).toHaveAttribute("aria-busy", "true");
  });

  it("stays art-free on an honest empty history", () => {
    const { container } = renderList({ ok: true, data: rows() });

    expect(
      screen.getByText(
        "No reports created yet. Reports you download will appear here so you can download them again later.",
      ),
    ).toBeInTheDocument();
    expect(container.querySelector("svg")).toBeNull();
  });
});

describe("ReportHistoryList: rows for the chosen report type", () => {
  it("lists only the chosen type, counts them, and keeps the scope counts honest", () => {
    const { container } = renderList({
      ok: true,
      data: [
        row({ id: "r-1", technicianCount: null }),
        row({ id: "r-2", technicianCount: 1 }),
        row({ id: "r-3", technicianCount: 3 }),
        row({ id: "r-4", technicianCount: 0 }),
        row({ id: "other", reportType: "technician_job_activity" }),
      ],
    });

    expect(screen.getByText("4")).toBeInTheDocument();
    expect(container.querySelectorAll("li")).toHaveLength(4);
    expect(screen.getAllByText("16 Oct 2026 – 14 Nov 2026")).toHaveLength(4);
    expect(screen.getByText(/All offices · All employees · Created:/)).toBeInTheDocument();
    expect(screen.getByText(/^All offices · 1 Employee · Created:/)).toBeInTheDocument();
    expect(screen.getByText(/^All offices · 3 Employees · Created:/)).toBeInTheDocument();
    expect(screen.getByText(/^All offices · 0 Employees · Created:/)).toBeInTheDocument();
    expect(screen.queryByText(/Job Activity/)).toBeNull();
  });

  it("pluralises office scope and keeps the employee scope on attendance rows", () => {
    renderList({
      ok: true,
      data: [
        row({ id: "r-1", officeCount: 1, technicianCount: 2 }),
        row({ id: "r-2", officeCount: 3, technicianCount: null }),
      ],
    });
    expect(screen.getByText(/^1 Office · 2 Employees · Created:/)).toBeInTheDocument();
    expect(screen.getByText(/^3 Offices · All employees · Created:/)).toBeInTheDocument();
  });

  it("renders the job report's employee scope and a guarded null range", () => {
    render(
      <ReportHistoryList
        history={{
          ok: true,
          data: [
            row({
              id: "job-1",
              reportType: "technician_job_activity",
              technicianCount: 1,
              range: { startDate: null, endDate: null },
            }),
          ],
        }}
        reportType="technician_job_activity"
        busyId={null}
        busyKind={null}
        error={null}
        onDownload={() => {}}
        onRetry={() => {}}
        onRetryHistory={() => {}}
      />,
    );
    expect(screen.getByText("—")).toBeInTheDocument();
    expect(screen.getByText(/^1 Employee · Created:/)).toBeInTheDocument();
    expect(screen.queryByText(/All offices/)).toBeNull();
    expect(
      screen.getByRole("button", { name: "Download the undated Job Activity report" }),
    ).toBeInTheDocument();
  });

  it("shows the mapped failure reason on a failed row when the code is known", () => {
    renderList({
      ok: true,
      data: [
        row({
          id: "failed-1",
          status: "failed",
          errorCode: "REPORT_GENERATION_FAILED",
        }),
      ],
    });
    expect(
      screen.getByText("We could not create the report. Please try again."),
    ).toBeInTheDocument();
  });

  it("shows a fallback failure reason when the row has no known error code", () => {
    renderList({
      ok: true,
      data: [
        row({
          id: "failed-2",
          status: "failed",
          errorCode: "SOMETHING_NEW",
        }),
      ],
    });
    expect(
      screen.getByText("We could not create the report. Please try again."),
    ).toBeInTheDocument();
  });

  it("shows the empty line when only another type's reports exist", () => {
    renderList({
      ok: true,
      data: [row({ id: "other", reportType: "technician_job_activity" })],
    });
    expect(screen.queryByText("0")).toBeNull();
    expect(screen.queryByRole("list")).toBeNull();
    expect(screen.getByText(/No reports created yet\./)).toBeInTheDocument();
  });
});

describe("ReportHistoryList: row actions and busy states", () => {
  it("downloads a ready row with its accessible name and blocks the list while busy", () => {
    const downloaded: ReportHistoryRow[] = [];
    const ready = row();
    const view = render(
      <ReportHistoryList
        history={{ ok: true, data: [ready] }}
        reportType="attendance_report"
        busyId={null}
        busyKind={null}
        error={null}
        onDownload={(picked) => downloaded.push(picked)}
        onRetry={() => {}}
        onRetryHistory={() => {}}
      />,
    );
    const button = screen.getByRole("button", {
      name: "Download the 16 Oct 2026 – 14 Nov 2026 Attendance report",
    });
    expect(button).toBeEnabled();
    fireEvent.click(button);
    expect(downloaded).toEqual([ready]);

    view.rerender(
      <ReportHistoryList
        history={{ ok: true, data: [ready] }}
        reportType="attendance_report"
        busyId="r-1"
        busyKind="download"
        error={null}
        onDownload={() => {}}
        onRetry={() => {}}
        onRetryHistory={() => {}}
      />,
    );
    const preparing = screen.getByRole("button", { name: /16 Oct 2026/ });
    expect(preparing).toHaveTextContent("Preparing…");
    expect(preparing).toBeDisabled();
    expect(preparing).toHaveAttribute("aria-busy", "true");
  });

  it("retries a failed row, says Trying Again… only for its own retry, and disables siblings", () => {
    const retried: ReportHistoryRow[] = [];
    const failed = row({ id: "r-fail", status: "failed" });
    const sibling = row({ id: "r-ok", status: "ready" });
    const view = render(
      <ReportHistoryList
        history={{ ok: true, data: [failed, sibling] }}
        reportType="attendance_report"
        busyId={null}
        busyKind={null}
        error={null}
        onDownload={() => {}}
        onRetry={(picked) => retried.push(picked)}
        onRetryHistory={() => {}}
      />,
    );
    const retry = screen.getByRole("button", {
      name: "Retry the 16 Oct 2026 – 14 Nov 2026 Attendance report",
    });
    fireEvent.click(retry);
    expect(retried).toEqual([failed]);

    view.rerender(
      <ReportHistoryList
        history={{ ok: true, data: [failed, sibling] }}
        reportType="attendance_report"
        busyId="r-fail"
        busyKind="retry"
        error={null}
        onDownload={() => {}}
        onRetry={() => {}}
        onRetryHistory={() => {}}
      />,
    );
    const trying = screen.getByRole("button", { name: /Retry the 16 Oct 2026/ });
    expect(trying).toHaveTextContent("Trying Again…");
    expect(trying).toBeDisabled();
    expect(trying).toHaveAttribute("aria-busy", "true");
    const siblingDownload = screen.getByRole("button", { name: /Download the 16 Oct 2026/ });
    expect(siblingDownload).toBeDisabled();
    expect(siblingDownload).not.toHaveAttribute("aria-busy");
  });

  it("offers no action on a row that is still queued or generating", () => {
    renderList({
      ok: true,
      data: [row({ id: "q", status: "queued" }), row({ id: "g", status: "generating" })],
    });
    expect(screen.getAllByText("Queued")).toHaveLength(1);
    expect(screen.getAllByText("Generating")).toHaveLength(1);
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("shows the parent's action error as an alert only when present", () => {
    const view = render(
      <ReportHistoryList
        history={{ ok: true, data: [row()] }}
        reportType="attendance_report"
        busyId={null}
        busyKind={null}
        error="This report is not ready to download. Please create a new report."
        onDownload={() => {}}
        onRetry={() => {}}
        onRetryHistory={() => {}}
      />,
    );
    expect(screen.getByRole("alert")).toHaveTextContent(
      "This report is not ready to download. Please create a new report.",
    );

    view.rerender(
      <ReportHistoryList
        history={{ ok: true, data: [row()] }}
        reportType="attendance_report"
        busyId={null}
        busyKind={null}
        error={null}
        onDownload={() => {}}
        onRetry={() => {}}
        onRetryHistory={() => {}}
      />,
    );
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("clears its own retrying state when a fresh history slice arrives", () => {
    const view = renderList({ ok: false });
    fireEvent.click(screen.getByRole("button", { name: "Try Again" }));
    expect(screen.getByRole("button", { name: "Trying…" })).toBeDisabled();

    view.rerender(
      <ReportHistoryList
        history={{ ok: false }}
        reportType="attendance_report"
        busyId={null}
        busyKind={null}
        error={null}
        onDownload={() => {}}
        onRetry={() => {}}
        onRetryHistory={() => {}}
      />,
    );
    const retry = screen.getByRole("button", { name: "Try Again" });
    expect(retry).toBeEnabled();
    expect(screen.getByRole("alert")).not.toHaveAttribute("aria-busy");
  });
});
