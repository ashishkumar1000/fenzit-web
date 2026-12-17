import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, jest } from "bun:test";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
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
