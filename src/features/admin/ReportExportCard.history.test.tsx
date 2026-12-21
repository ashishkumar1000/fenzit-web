import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, jest } from "bun:test";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { writeSession } from "../../services/session";
import { resetToastsForTests } from "../../components/ui/toastStore";
import {
  clearApiBase,
  installFetchMock,
  jsonResponse,
  restoreFetchMock,
  sentRequests,
  setRespond,
  useApiBase,
} from "../../testing/fetchMock";
import { ReportExportCard } from "./ReportExportCard";
import type { ReportHistoryRow } from "./jobExportApi";
import type { Slice } from "./slice";

// The report history rows' actions: downloading a ready row (and refusing
// to claim a save that failed), refusing a row that is not ready, mapping a
// status failure, and retrying a failed row in place with the poll/timeout
// and save-failure outcomes.

beforeAll(() => useApiBase());
afterAll(() => clearApiBase());

const originalCreate = URL.createObjectURL;
const originalRevoke = URL.revokeObjectURL;
const originalClick = HTMLAnchorElement.prototype.click;

let anchorClicks: Array<{ href: string; download: string }> = [];
let retryHistory = 0;

beforeEach(() => {
  installFetchMock();
  jest.useFakeTimers();
  jest.setSystemTime(new Date("2026-12-17T06:00:00Z"));
  writeSession({ token: "tok-1", name: "Ravi" });
  resetToastsForTests();
  anchorClicks = [];
  retryHistory = 0;
  URL.createObjectURL = () => "blob:report";
  URL.revokeObjectURL = () => {};
  HTMLAnchorElement.prototype.click = function click(this: HTMLAnchorElement) {
    anchorClicks.push({ href: this.href, download: this.download });
  };
});

afterEach(() => {
  cleanup();
  jest.useRealTimers();
  restoreFetchMock();
  URL.createObjectURL = originalCreate;
  URL.revokeObjectURL = originalRevoke;
  HTMLAnchorElement.prototype.click = originalClick;
  window.localStorage.clear();
  resetToastsForTests();
});

async function settle(ms = 0): Promise<void> {
  await act(async () => {
    if (ms > 0) jest.advanceTimersByTime(ms);
    for (let i = 0; i < 20; i += 1) await Promise.resolve();
  });
}

const EMPTY_HISTORY: Slice<ReportHistoryRow[]> = { ok: true, data: [] };

function historyRow(overrides: Partial<ReportHistoryRow> = {}): ReportHistoryRow {
  return {
    id: "r-1",
    reportType: "attendance_report",
    range: { startDate: "2026-10-16", endDate: "2026-11-14" },
    technicianCount: null,
    status: "ready",
    errorCode: null,
    createdAt: "2026-11-14T09:30:00Z",
    completedAt: null,
    ...overrides,
  };
}

function renderCard(history: Slice<ReportHistoryRow[]> = EMPTY_HISTORY): ReturnType<typeof render> {
  return render(
    <ReportExportCard
      reportType="attendance_report"
      history={history}
      onRetryHistory={() => {
        retryHistory += 1;
      }}
    />,
  );
}

function readyFile(url = "https://files.test/r-1.pdf", filename?: string): Response {
  return jsonResponse({
    id: "r-1",
    status: "ready",
    file: filename === undefined ? { url } : { filename, url },
  });
}

describe("ReportExportCard: history row actions", () => {
  it("downloads a ready row, reporting save refusal without claiming success", async () => {
    setRespond((url) => {
      if (url.endsWith("/api/v1/reports/r-1")) return readyFile();
      throw new TypeError(`offline: ${url}`);
    });
    renderCard({ ok: true, data: [historyRow()] });
    fireEvent.click(screen.getByRole("button", { name: /Download the 16 Oct 2026/ }));
    await settle();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Your browser did not save the file. Try the download again.",
    );
    expect(screen.getByRole("button", { name: /Download the 16 Oct 2026/ })).toBeEnabled();
  });

  it("refuses a row that is not ready and maps a status failure", async () => {
    setRespond((url) => {
      if (url.endsWith("/api/v1/reports/r-1")) {
        return jsonResponse({ id: "r-1", status: "generating" });
      }
      throw new TypeError(`offline: ${url}`);
    });
    renderCard({ ok: true, data: [historyRow()] });
    fireEvent.click(screen.getByRole("button", { name: /Download the 16 Oct 2026/ }));
    await settle();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "This report is not ready to download. Please create a new report.",
    );

    setRespond((url) => {
      if (url.endsWith("/api/v1/reports/r-1")) {
        return jsonResponse({ error_code: "INTERNAL_ERROR" }, 500);
      }
      throw new TypeError(`offline: ${url}`);
    });
    fireEvent.click(screen.getByRole("button", { name: /Download the 16 Oct 2026/ }));
    await settle();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Something went wrong. Please try again in a few moments.",
    );
  });

  it("retries a failed row in place, polls it, and refreshes history twice", async () => {
    let retryCalls = 0;
    setRespond((url) => {
      if (url.endsWith("/api/v1/reports/r-fail/retry")) {
        retryCalls += 1;
        return new Response(null, { status: 204 });
      }
      if (url.endsWith("/api/v1/reports/r-fail")) return readyFile("https://files.test/r-fail.pdf");
      if (url.startsWith("https://files.test/")) return new Response("pdf-bytes");
      throw new TypeError(`offline: ${url}`);
    });
    renderCard({ ok: true, data: [historyRow({ id: "r-fail", status: "failed" })] });
    fireEvent.click(screen.getByRole("button", { name: /Retry the 16 Oct 2026/ }));
    await settle();
    const post = sentRequests().find((r) => r.method === "POST");
    expect(post?.url).toBe("https://api.test.example/api/v1/reports/r-fail/retry");
    expect(post?.headers.get("Authorization")).toBe("Bearer tok-1");
    expect(post?.body).toBeUndefined();
    expect(retryCalls).toBe(1);
    expect(retryHistory).toBe(1);
    expect(screen.getByRole("button", { name: /Retry the 16 Oct 2026/ })).toHaveTextContent(
      "Trying Again…",
    );
    await settle(2000);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(retryHistory).toBe(2);
    expect(anchorClicks).toHaveLength(1);
    expect(anchorClicks[0]?.download).toBe("fenzit-report.pdf");
  });

  it("reports a retry still building at the timeout and a failed retry request", async () => {
    setRespond((url) => {
      if (url.endsWith("/api/v1/reports/r-1/retry")) return new Response(null, { status: 204 });
      if (url.endsWith("/api/v1/reports/r-1")) {
        return jsonResponse({ id: "r-1", status: "generating" });
      }
      throw new TypeError(`offline: ${url}`);
    });
    renderCard({ ok: true, data: [historyRow({ id: "r-1", status: "failed" })] });
    fireEvent.click(screen.getByRole("button", { name: /Retry the 16 Oct 2026/ }));
    await settle();
    for (let i = 0; i < 20; i += 1) await settle(2000);
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Your report is still being prepared. Please wait a minute and try again.",
    );
    expect(retryHistory).toBe(1);

    setRespond((url) => {
      if (url.endsWith("/api/v1/reports/r-1/retry")) {
        return jsonResponse({ error_code: "INTERNAL_ERROR" }, 500);
      }
      throw new TypeError(`offline: ${url}`);
    });
    fireEvent.click(screen.getByRole("button", { name: /Retry the 16 Oct 2026/ }));
    await settle();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Something went wrong. Please try again in a few moments.",
    );
    expect(retryHistory).toBe(1);
  });

  it("disables Download Report while a history row action is in flight", async () => {
    let resolveStatus!: (value: Response) => void;
    const statusGate = new Promise<Response>((resolve) => {
      resolveStatus = resolve;
    });
    setRespond((url) => {
      if (url.endsWith("/api/v1/reports/r-1")) return statusGate;
      throw new TypeError(`offline: ${url}`);
    });
    renderCard({ ok: true, data: [historyRow()] });
    fireEvent.click(screen.getByRole("button", { name: /Download the 16 Oct 2026/ }));
    await settle();
    expect(screen.getByRole("button", { name: "Download Report" })).toBeDisabled();
    expect(
      sentRequests().filter((r) => r.method === "POST" && r.url.endsWith("/api/v1/reports")),
    ).toHaveLength(0);
    await act(async () => {
      resolveStatus(jsonResponse({ id: "r-1", status: "generating" }));
    });
    await settle();
    expect(screen.getByRole("button", { name: "Download Report" })).toBeEnabled();
  });

  it("maps a failed retry status error code into the alert copy", async () => {
    setRespond((url) => {
      if (url.endsWith("/api/v1/reports/r-1/retry")) return new Response(null, { status: 204 });
      if (url.endsWith("/api/v1/reports/r-1")) {
        return jsonResponse({
          id: "r-1",
          status: "failed",
          error: { code: "REPORT_PRESIGN_FAILED" },
        });
      }
      throw new TypeError(`offline: ${url}`);
    });
    renderCard({ ok: true, data: [historyRow({ id: "r-1", status: "failed" })] });
    fireEvent.click(screen.getByRole("button", { name: /Retry the 16 Oct 2026/ }));
    await settle();
    await settle(2000);
    expect(screen.getByRole("alert")).toHaveTextContent(
      "The report file is not available right now. Please try again in a moment.",
    );
  });

  it("uses the fallback retry failure copy when the failed status carries no code", async () => {
    setRespond((url) => {
      if (url.endsWith("/api/v1/reports/r-1/retry")) return new Response(null, { status: 204 });
      if (url.endsWith("/api/v1/reports/r-1")) {
        return jsonResponse({ id: "r-1", status: "failed" });
      }
      throw new TypeError(`offline: ${url}`);
    });
    renderCard({ ok: true, data: [historyRow({ id: "r-1", status: "failed" })] });
    fireEvent.click(screen.getByRole("button", { name: /Retry the 16 Oct 2026/ }));
    await settle();
    await settle(2000);
    expect(screen.getByRole("alert")).toHaveTextContent(
      "We could not create the report. Please try again.",
    );
  });

  it("reports a retry whose file save is refused without claiming a download", async () => {
    setRespond((url) => {
      if (url.endsWith("/api/v1/reports/r-1/retry")) return new Response(null, { status: 204 });
      if (url.endsWith("/api/v1/reports/r-1")) return readyFile();
      if (url.startsWith("https://files.test/")) return jsonResponse({ error: "gone" }, 404);
      throw new TypeError(`offline: ${url}`);
    });
    renderCard({ ok: true, data: [historyRow({ id: "r-1", status: "failed" })] });
    fireEvent.click(screen.getByRole("button", { name: /Retry the 16 Oct 2026/ }));
    await settle();
    await settle(2000);
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Your browser did not save the file. Try the download again.",
    );
    expect(anchorClicks).toHaveLength(0);
    expect(retryHistory).toBe(2);
  });
});
