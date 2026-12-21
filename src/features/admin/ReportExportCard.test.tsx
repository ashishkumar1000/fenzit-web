import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, jest } from "bun:test";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { FILE_TIMEOUT_MS } from "../../services/api";
import { writeSession } from "../../services/session";
import { resetToastsForTests, getToastsSnapshot } from "../../components/ui/toastStore";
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
import type { ReportHistoryRow, RosterPerson } from "./jobExportApi";
import type { Slice } from "./slice";
// The report generate flow: validation, picker, post-and-poll, deadline and honest save reporting.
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
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}
async function settle(ms = 0): Promise<void> {
  await act(async () => {
    if (ms > 0) jest.advanceTimersByTime(ms);
    for (let i = 0; i < 20; i += 1) await Promise.resolve();
  });
}
const EMPTY_HISTORY: Slice<ReportHistoryRow[]> = { ok: true, data: [] };
function renderCard(
  props: Partial<Parameters<typeof ReportExportCard>[0]> = {},
): ReturnType<typeof render> {
  return render(
    <ReportExportCard
      reportType="attendance_report"
      history={EMPTY_HISTORY}
      onRetryHistory={() => {
        retryHistory += 1;
      }}
      {...props}
    />,
  );
}
const EMPLOYEES: Slice<RosterPerson[]> = {
  ok: true,
  data: [
    { id: "e-1", name: "Asha V", phone: "+91 90000 00001", employeeCode: "EMP-1" },
    { id: "e-2", name: "Bunty R", phone: "+91 90000 00002", employeeCode: "" },
  ],
};
function readyFile(url = "https://files.test/r-1.pdf", filename?: string): Response {
  return jsonResponse({
    id: "r-1",
    status: "ready",
    file: filename === undefined ? { url } : { filename, url },
  });
}
describe("ReportExportCard: validation and picker states", () => {
  it("refuses inverted or missing dates before any request", () => {
    renderCard();
    const from = screen.getByLabelText("From Date");
    const to = screen.getByLabelText("To Date");
    fireEvent.change(from, { target: { value: "2026-12-20" } });
    fireEvent.change(to, { target: { value: "2026-12-10" } });
    expect(screen.getByRole("alert")).toHaveTextContent("Start date cannot be after the end date.");
    expect(screen.getByRole("button", { name: "Download Report" })).toBeDisabled();
    fireEvent.change(from, { target: { value: "" } });
    expect(screen.getByText(/Please select both start and end dates/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Download Report" })).toBeDisabled();
    expect(sentRequests()).toHaveLength(0);
  });
  it("shows the employee picker only when the roster loaded, and degrades a failed roster", () => {
    const attendance = renderCard();
    expect(screen.queryByRole("button", { name: /Employee/ })).toBeNull();
    expect(screen.getByText(/A PDF showing attendance for all offices/)).toBeInTheDocument();
    attendance.unmount();
    renderCard({
      reportType: "technician_job_activity",
      employees: { ok: false },
    });
    expect(screen.getByRole("alert")).toHaveTextContent(
      "We could not load the employee list. The report will include all employees.",
    );
    fireEvent.click(screen.getByRole("button", { name: "Try Again" }));
    expect(retryHistory).toBe(1);
    expect(screen.queryByRole("button", { name: /Employee/ })).toBeNull();
  });
});
describe("ReportExportCard: generating a report", () => {
  it("selects an employee, uses the chosen dates, polls, and saves with a fallback filename", async () => {
    setRespond((url) => {
      if (url.endsWith("/api/v1/reports")) return jsonResponse({ id: "r-1" });
      if (url.endsWith("/api/v1/reports/r-1")) return readyFile();
      if (url.startsWith("https://files.test/")) return new Response("pdf-bytes");
      throw new TypeError(`offline: ${url}`);
    });
    renderCard({ reportType: "technician_job_activity", employees: EMPLOYEES });
    fireEvent.change(screen.getByLabelText("From Date"), { target: { value: "2026-10-16" } });
    fireEvent.change(screen.getByLabelText("To Date"), { target: { value: "2026-11-14" } });
    fireEvent.click(screen.getByRole("button", { name: /Employee/ }));
    fireEvent.click(screen.getByRole("option", { name: /Asha V/ }));
    fireEvent.click(screen.getByRole("button", { name: "Download Report" }));
    expect(screen.getByRole("button", { name: "Preparing…" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Preparing…" })).toHaveAttribute("aria-busy", "true");
    expect(
      screen.getByText(/Preparing your report\. This may take a few seconds/),
    ).toBeInTheDocument();
    await settle();
    const queued = sentRequests().find(
      (r) => r.method === "POST" && r.url.endsWith("/api/v1/reports"),
    );
    expect(queued?.headers.get("Authorization")).toBe("Bearer tok-1");
    expect(queued?.body).toEqual({
      reportType: "technician_job_activity",
      startDate: "2026-10-16",
      endDate: "2026-11-14",
      technicianIds: ["e-1"],
    });
    expect(sentRequests().some((r) => r.url.includes("/reports/r-1"))).toBe(false);
    await settle(2000);
    expect(screen.getByRole("status")).toHaveTextContent("Report downloaded successfully.");
    expect(screen.getByRole("link", { name: "Download Again" })).toHaveAttribute(
      "href",
      "https://files.test/r-1.pdf",
    );
    expect(anchorClicks).toHaveLength(1);
    expect(anchorClicks[0]?.download).toBe("fenzit-report.pdf");
    const fileGet = sentRequests().find((r) => r.url.startsWith("https://files.test/"));
    expect(fileGet?.headers.has("Authorization")).toBe(false);
    expect(retryHistory).toBe(1);
  });
  it("keeps the ready link and refuses to claim a save when the file fetch is refused", async () => {
    setRespond((url) => {
      if (url.endsWith("/api/v1/reports")) return jsonResponse({ id: "r-1" });
      if (url.endsWith("/api/v1/reports/r-1")) return readyFile();
      if (url.startsWith("https://files.test/")) return jsonResponse({ error: "gone" }, 404);
      throw new TypeError(`offline: ${url}`);
    });
    renderCard();
    fireEvent.click(screen.getByRole("button", { name: "Download Report" }));
    await settle();
    await settle(2000);
    expect(screen.getByRole("status")).toHaveTextContent(
      "Your browser did not save the file. Try the download again.",
    );
    expect(screen.getByRole("link", { name: "Download Again" })).toHaveAttribute(
      "href",
      "https://files.test/r-1.pdf",
    );
    expect(anchorClicks).toHaveLength(0);
    expect(retryHistory).toBe(1);
  });
  it("keeps the working controls pending while the queue request is in flight", async () => {
    const gate = deferred<Response>();
    setRespond(() => gate.promise);
    renderCard();
    fireEvent.click(screen.getByRole("button", { name: "Download Report" }));
    await settle();
    expect(screen.getByRole("button", { name: "Preparing…" })).toBeDisabled();
    await act(async () => {
      gate.resolve(jsonResponse({ error_code: "FORBIDDEN", message: "nope" }, 403));
    });
    await settle();
    expect(screen.getByRole("alert")).toHaveTextContent("You are not allowed to do this.");
    expect(screen.getByRole("button", { name: "Download Report" })).toBeEnabled();
    expect(retryHistory).toBe(0);
  });
  it("maps a refused request and toasts a dead session", async () => {
    setRespond(() => jsonResponse({ error_code: "UNAUTHORIZED", message: "token gone" }, 401));
    renderCard();
    fireEvent.click(screen.getByRole("button", { name: "Download Report" }));
    await settle();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Your session has expired. Please sign in again.",
    );
    expect(getToastsSnapshot()).toHaveLength(1);
    expect(getToastsSnapshot()[0]?.message).toBe(
      "Your session has ended. Please sign in again to continue.",
    );
    expect(retryHistory).toBe(0);
  });
  it("reports a failed job and does not download anything", async () => {
    setRespond((url) => {
      if (url.endsWith("/api/v1/reports")) return jsonResponse({ id: "r-1" });
      if (url.endsWith("/api/v1/reports/r-1")) {
        return jsonResponse({ id: "r-1", status: "failed" });
      }
      throw new TypeError(`offline: ${url}`);
    });
    renderCard();
    fireEvent.click(screen.getByRole("button", { name: "Download Report" }));
    await settle();
    await settle(2000);
    expect(screen.getByRole("alert")).toHaveTextContent(
      "We could not create the report. Please try again.",
    );
    expect(anchorClicks).toHaveLength(0);
    expect(sentRequests().some((r) => r.url.startsWith("https://files.test/"))).toBe(false);
  });
  it("rides over one failed poll and keeps polling until the file is ready", async () => {
    let polls = 0;
    setRespond((url) => {
      if (url.endsWith("/api/v1/reports")) return jsonResponse({ id: "r-1" });
      if (url.endsWith("/api/v1/reports/r-1")) {
        polls += 1;
        if (polls === 1) throw new TypeError("blip");
        return readyFile("https://files.test/r-1.pdf", "named.pdf");
      }
      if (url.startsWith("https://files.test/")) return new Response("pdf-bytes");
      throw new TypeError(`offline: ${url}`);
    });
    renderCard();
    fireEvent.click(screen.getByRole("button", { name: "Download Report" }));
    await settle();
    await settle(2000);
    expect(polls).toBe(1);
    expect(screen.getByRole("button", { name: "Preparing…" })).toBeDisabled();
    await settle(2000);
    expect(polls).toBe(2);
    expect(screen.getByRole("status")).toHaveTextContent("Report downloaded successfully.");
    expect(anchorClicks[0]?.download).toBe("named.pdf");
  });
  it("stops at the attempt cap with the longer-wait message", async () => {
    let polls = 0;
    setRespond((url) => {
      if (url.endsWith("/api/v1/reports")) return jsonResponse({ id: "r-1" });
      if (url.endsWith("/api/v1/reports/r-1")) {
        polls += 1;
        return jsonResponse({ id: "r-1", status: "ready", file: null });
      }
      throw new TypeError(`offline: ${url}`);
    });
    renderCard();
    fireEvent.click(screen.getByRole("button", { name: "Download Report" }));
    await settle();
    for (let i = 0; i < 20; i += 1) await settle(2000);
    expect(polls).toBe(20);
    expect(screen.getByRole("alert")).toHaveTextContent(
      "This report is taking longer than expected. Please try again in a minute.",
    );
    expect(screen.getByRole("button", { name: "Download Report" })).toBeEnabled();
  });
  it("stops polling at the 180s wall-clock deadline before the attempt cap", async () => {
    let polls = 0;
    setRespond((url) => {
      if (url.endsWith("/api/v1/reports")) return jsonResponse({ id: "r-1" });
      if (url.endsWith("/api/v1/reports/r-1")) {
        polls += 1;
        return jsonResponse({ id: "r-1", status: "queued" });
      }
      throw new TypeError(`offline: ${url}`);
    });
    renderCard();
    fireEvent.click(screen.getByRole("button", { name: "Download Report" }));
    await settle();
    jest.setSystemTime(Date.now() + 180_001);
    await settle(2000);
    expect(polls).toBe(1);
    expect(screen.getByRole("alert")).toHaveTextContent(
      "This report is taking longer than expected. Please try again in a minute.",
    );
    expect(screen.getByRole("button", { name: "Download Report" })).toBeEnabled();
  });
});

describe("ReportExportCard: validation priority, polling errors, abort and overlap", () => {
  it("shows exactly one validation alert in priority order and describes both date fields", () => {
    renderCard();
    const from = screen.getByLabelText("From Date");
    const to = screen.getByLabelText("To Date");
    fireEvent.change(from, { target: { value: "2026-12-15" } });
    fireEvent.change(to, { target: { value: "2026-12-10" } });
    expect(screen.getAllByRole("alert")).toHaveLength(1);
    expect(screen.getByRole("alert")).toHaveTextContent("Start date cannot be after the end date.");

    fireEvent.change(from, { target: { value: "2026-12-01" } });
    fireEvent.change(to, { target: { value: "2026-12-18" } });
    expect(screen.getAllByRole("alert")).toHaveLength(1);
    expect(screen.getByRole("alert")).toHaveTextContent("The end date cannot be after today.");
    expect(to).toHaveAttribute("max", "2026-12-17");

    fireEvent.change(from, { target: { value: "2026-09-01" } });
    fireEvent.change(to, { target: { value: "2026-12-17" } });
    expect(screen.getAllByRole("alert")).toHaveLength(1);
    expect(screen.getByRole("alert")).toHaveTextContent(
      "A report can cover up to 92 days at a time. Choose a shorter range.",
    );
    expect(from).toHaveAttribute("aria-invalid", "true");
    expect(to).toHaveAttribute("aria-invalid", "true");
    const describedBy = to.getAttribute("aria-describedby");
    expect(describedBy).toBeTruthy();
    expect(from.getAttribute("aria-describedby")).toBe(describedBy);
    expect(screen.getByRole("alert").id).toBe(describedBy ?? "");
    expect(screen.getByRole("button", { name: "Download Report" })).toBeDisabled();

    fireEvent.change(to, { target: { value: "" } });
    expect(screen.getAllByRole("alert")).toHaveLength(1);
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Please select both start and end dates to download the report.",
    );
  });

  it("accepts an exactly 92-day range and rejects 93 days", () => {
    renderCard();
    const from = screen.getByLabelText("From Date");
    const to = screen.getByLabelText("To Date");
    fireEvent.change(from, { target: { value: "2026-09-17" } });
    fireEvent.change(to, { target: { value: "2026-12-17" } });
    expect(screen.queryByRole("alert")).toBeNull();
    expect(from).not.toHaveAttribute("aria-invalid");
    expect(screen.getByRole("button", { name: "Download Report" })).toBeEnabled();

    fireEvent.change(from, { target: { value: "2026-09-16" } });
    expect(screen.getByRole("alert")).toHaveTextContent(
      "A report can cover up to 92 days at a time. Choose a shorter range.",
    );
    expect(screen.getByRole("button", { name: "Download Report" })).toBeDisabled();
  });

  it("maps a server VALIDATION_ERROR on the report window to date-specific copy", async () => {
    setRespond(() => jsonResponse({ error_code: "VALIDATION_ERROR", message: "bad dates" }, 400));
    renderCard();
    fireEvent.click(screen.getByRole("button", { name: "Download Report" }));
    await settle();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Check the selected dates and scope, then try again.",
    );
  });

  it("stops polling when a status read returns 4xx and surfaces the session toast", async () => {
    let polls = 0;
    setRespond((url) => {
      if (url.endsWith("/api/v1/reports")) return jsonResponse({ id: "r-1" });
      if (url.endsWith("/api/v1/reports/r-1")) {
        polls += 1;
        return jsonResponse({ error_code: "UNAUTHORIZED", message: "gone" }, 401);
      }
      throw new TypeError(`offline: ${url}`);
    });
    renderCard();
    fireEvent.click(screen.getByRole("button", { name: "Download Report" }));
    await settle();
    await settle(2000);
    expect(polls).toBe(1);
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Your session has expired. Please sign in again.",
    );
    expect(getToastsSnapshot()).toHaveLength(1);
  });

  it("keeps polling through a transient 429 rate-limit poll response", async () => {
    let polls = 0;
    setRespond((url) => {
      if (url.endsWith("/api/v1/reports")) return jsonResponse({ id: "r-1" });
      if (url.endsWith("/api/v1/reports/r-1")) {
        polls += 1;
        if (polls === 1) {
          return jsonResponse({ error_code: "RATE_LIMITED", message: "slow down" }, 429);
        }
        return readyFile();
      }
      if (url.startsWith("https://files.test/")) return new Response("pdf-bytes");
      throw new TypeError(`offline: ${url}`);
    });
    renderCard();
    fireEvent.click(screen.getByRole("button", { name: "Download Report" }));
    await settle();
    await settle(2000);
    expect(polls).toBe(1);
    expect(screen.getByRole("button", { name: "Preparing…" })).toBeDisabled();
    await settle(2000);
    expect(polls).toBe(2);
    expect(screen.getByRole("status")).toHaveTextContent("Report downloaded successfully.");
  });

  it("reads the failed status error.code into the mapped failure copy", async () => {
    setRespond((url) => {
      if (url.endsWith("/api/v1/reports")) return jsonResponse({ id: "r-1" });
      if (url.endsWith("/api/v1/reports/r-1")) {
        return jsonResponse({
          id: "r-1",
          status: "failed",
          error: { code: "REPORT_PRESIGN_FAILED" },
        });
      }
      throw new TypeError(`offline: ${url}`);
    });
    renderCard();
    fireEvent.click(screen.getByRole("button", { name: "Download Report" }));
    await settle();
    await settle(2000);
    expect(screen.getByRole("alert")).toHaveTextContent(
      "The report file is not available right now. Please try again in a moment.",
    );
  });

  it("aborts the inter-poll wait and never calls status after unmount", async () => {
    let statusCalls = 0;
    setRespond((url) => {
      if (url.endsWith("/api/v1/reports")) return jsonResponse({ id: "r-1" });
      if (url.endsWith("/api/v1/reports/r-1")) {
        statusCalls += 1;
        return readyFile();
      }
      throw new TypeError(`offline: ${url}`);
    });
    const view = renderCard();
    fireEvent.click(screen.getByRole("button", { name: "Download Report" }));
    await settle();
    expect(statusCalls).toBe(0);
    view.unmount();
    await settle(2000);
    expect(statusCalls).toBe(0);
  });

  it("aborts before polling when unmounted while the queue request is still in flight", async () => {
    const gate = deferred<Response>();
    setRespond(() => gate.promise);
    const view = renderCard();
    fireEvent.click(screen.getByRole("button", { name: "Download Report" }));
    await settle();
    view.unmount();
    await act(async () => {
      gate.resolve(jsonResponse({ id: "r-1" }));
    });
    await settle(2000);
    expect(sentRequests().some((r) => r.url.endsWith("/api/v1/reports/r-1"))).toBe(false);
  });

  it("disables history row actions while the card's generate is working", async () => {
    const pending = deferred<Response>();
    setRespond(() => pending.promise);
    renderCard({
      history: {
        ok: true,
        data: [
          {
            id: "r-1",
            reportType: "attendance_report",
            range: { startDate: "2026-10-16", endDate: "2026-11-14" },
            technicianCount: null,
            officeCount: null,
            status: "ready",
            errorCode: null,
            createdAt: "2026-11-14T09:30:00Z",
            completedAt: null,
          },
        ],
      },
    });
    const rowDownload = screen.getByRole("button", { name: /Download the 16 Oct 2026/ });
    expect(rowDownload).toBeEnabled();
    fireEvent.click(screen.getByRole("button", { name: "Download Report" }));
    await settle();
    expect(screen.getByRole("button", { name: "Preparing…" })).toBeDisabled();
    expect(rowDownload).toBeDisabled();
    await act(async () => {
      pending.resolve(jsonResponse({ error_code: "INTERNAL_SERVER_ERROR" }, 500));
    });
    await settle();
    expect(rowDownload).toBeEnabled();
  });

  it("aborts a stalled PDF fetch at the file timeout and reports the save failure", async () => {
    let fileSignal: AbortSignal | undefined;
    const mockFetch = globalThis.fetch;
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input).startsWith("https://files.test/")) {
        fileSignal = init?.signal ?? undefined;
        return new Promise<Response>((_resolve, reject) => {
          const onAbort = () => reject(new DOMException("Aborted", "AbortError"));
          if (init?.signal?.aborted) onAbort();
          else init?.signal?.addEventListener("abort", onAbort, { once: true });
        });
      }
      return mockFetch(input, init);
    }) as typeof fetch;
    setRespond((url) => {
      if (url.endsWith("/api/v1/reports")) return jsonResponse({ id: "r-1" });
      if (url.endsWith("/api/v1/reports/r-1")) return readyFile();
      throw new TypeError(`offline: ${url}`);
    });
    renderCard();
    fireEvent.click(screen.getByRole("button", { name: "Download Report" }));
    await settle();
    await settle(2000);
    expect(fileSignal).toBeDefined();
    expect(anchorClicks).toHaveLength(0);
    await act(async () => {
      jest.advanceTimersByTime(FILE_TIMEOUT_MS);
      for (let i = 0; i < 10; i += 1) await Promise.resolve();
    });
    expect(fileSignal?.aborted).toBe(true);
    expect(anchorClicks).toHaveLength(0);
    expect(screen.getByRole("status")).toHaveTextContent(
      "Your browser did not save the file. Try the download again.",
    );
  });

  it("aborts an in-flight PDF fetch on unmount without saving a file", async () => {
    let fileSignal: AbortSignal | undefined;
    const mockFetch = globalThis.fetch;
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input).startsWith("https://files.test/")) {
        fileSignal = init?.signal ?? undefined;
        return new Promise<Response>((_resolve, reject) => {
          const onAbort = () => reject(new DOMException("Aborted", "AbortError"));
          if (init?.signal?.aborted) onAbort();
          else init?.signal?.addEventListener("abort", onAbort, { once: true });
        });
      }
      return mockFetch(input, init);
    }) as typeof fetch;
    setRespond((url) => {
      if (url.endsWith("/api/v1/reports")) return jsonResponse({ id: "r-1" });
      if (url.endsWith("/api/v1/reports/r-1")) return readyFile();
      throw new TypeError(`offline: ${url}`);
    });
    const view = renderCard();
    fireEvent.click(screen.getByRole("button", { name: "Download Report" }));
    await settle();
    await settle(2000);
    expect(fileSignal).toBeDefined();
    view.unmount();
    await settle();
    expect(fileSignal?.aborted).toBe(true);
    expect(anchorClicks).toHaveLength(0);
  });

  it("drops a stale selected employee when the job roster fails", async () => {
    setRespond((url) => {
      if (url.endsWith("/api/v1/reports")) return jsonResponse({ id: "r-1" });
      if (url.endsWith("/api/v1/reports/r-1")) return jsonResponse({ id: "r-1", status: "queued" });
      throw new TypeError(`offline: ${url}`);
    });
    const view = renderCard({ reportType: "technician_job_activity", employees: EMPLOYEES });
    fireEvent.click(screen.getByRole("button", { name: /Employee/ }));
    fireEvent.click(screen.getByRole("option", { name: /Asha V/ }));
    view.rerender(
      <ReportExportCard
        reportType="technician_job_activity"
        history={EMPTY_HISTORY}
        employees={{ ok: false }}
        onRetryHistory={() => {
          retryHistory += 1;
        }}
      />,
    );
    expect(screen.getByText(/The report will include all employees/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Download Report" }));
    await settle();
    const queued = sentRequests().find(
      (r) => r.method === "POST" && r.url.endsWith("/api/v1/reports"),
    );
    expect(queued?.body).toMatchObject({ technicianIds: [] });
  });

  it("scopes an attendance report to multiple offices and employees", async () => {
    setRespond((url) => {
      if (url.endsWith("/api/v1/reports")) return jsonResponse({ id: "r-1" });
      if (url.endsWith("/api/v1/reports/r-1")) return readyFile();
      if (url.startsWith("https://files.test/")) return new Response("pdf-bytes");
      throw new TypeError(`offline: ${url}`);
    });
    renderCard({
      offices: {
        ok: true,
        data: [
          { id: "o-1", name: "HQ", archived: false },
          { id: "o-2", name: "Old Branch", archived: true },
        ],
      },
      attendanceEmployees: EMPLOYEES,
    });
    fireEvent.click(screen.getByRole("button", { name: /Offices/ }));
    fireEvent.click(screen.getByRole("button", { name: "HQ" }));
    expect(screen.getByText("Archived")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Old Branch/ }));
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(screen.getByRole("button", { name: /2 offices/ })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Employees/ }));
    fireEvent.click(screen.getByRole("button", { name: /Asha V/ }));
    fireEvent.click(screen.getByRole("button", { name: /Bunty R/ }));
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(screen.getByRole("button", { name: /2 employees/ })).toBeInTheDocument();
    expect(
      screen.getByText(
        "A PDF showing attendance for the selected offices and the selected employees during the selected dates.",
      ),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Download Report" }));
    await settle();
    await settle(2000);
    const queued = sentRequests().find(
      (r) => r.method === "POST" && r.url.endsWith("/api/v1/reports"),
    );
    expect(queued?.body).toMatchObject({
      reportType: "attendance_report",
      technicianIds: ["e-1", "e-2"],
      officeIds: ["o-1", "o-2"],
    });
  });

  it("drops a previously selected employee when a refreshed roster no longer contains them", async () => {
    setRespond((url) => {
      if (url.endsWith("/api/v1/reports")) return jsonResponse({ id: "r-1" });
      if (url.endsWith("/api/v1/reports/r-1")) return jsonResponse({ id: "r-1", status: "queued" });
      throw new TypeError(`offline: ${url}`);
    });
    const view = renderCard({ reportType: "technician_job_activity", employees: EMPLOYEES });
    fireEvent.click(screen.getByRole("button", { name: /Employee/ }));
    fireEvent.click(screen.getByRole("option", { name: /Asha V/ }));
    view.rerender(
      <ReportExportCard
        reportType="technician_job_activity"
        history={EMPTY_HISTORY}
        employees={{
          ok: true,
          data: [
            EMPLOYEES.ok
              ? EMPLOYEES.data[1]!
              : { id: "e-2", name: "Bunty R", phone: "", employeeCode: "" },
          ],
        }}
        onRetryHistory={() => {
          retryHistory += 1;
        }}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Download Report" }));
    await settle();
    const queued = sentRequests().find(
      (r) => r.method === "POST" && r.url.endsWith("/api/v1/reports"),
    );
    expect(queued?.body).toMatchObject({ technicianIds: [] });
    view.rerender(
      <ReportExportCard
        reportType="technician_job_activity"
        history={EMPTY_HISTORY}
        employees={EMPLOYEES}
        onRetryHistory={() => {
          retryHistory += 1;
        }}
      />,
    );
    expect(screen.getByRole("button", { name: /Employee/ }).textContent).toContain("All Employees");
  });
});
