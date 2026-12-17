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
