import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { fetchReportHistory, fetchReportStatus, requestReport, retryReport } from "./jobExportApi";
import { clearSession, writeSession } from "../../services/session";
import {
  clearApiBase,
  installFetchMock,
  jsonResponse,
  restoreFetchMock,
  sentRequests,
  setRespond,
  useApiBase,
} from "../../testing/fetchMock";

// Report history/queue/retry client contract: malformed history shapes are
// refused, retry posts with no JSON content-type, report requests send only
// the documented body keys and require a real ack id.

beforeAll(() => useApiBase());
afterAll(() => clearApiBase());

beforeEach(() => {
  installFetchMock();
  writeSession({ token: "tok-owner", name: "Ravi" });
});

afterEach(() => {
  restoreFetchMock();
  clearSession();
  window.localStorage.clear();
});

function historyRow(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: "rep-1",
    reportType: "technician_job_activity",
    range: { startDate: "2026-10-01", endDate: "2026-10-31" },
    technicianCount: 2,
    status: "ready",
    errorCode: null,
    createdAt: "2026-11-19T10:00:00+05:30",
    completedAt: null,
    ...overrides,
  };
}

describe("fetchReportHistory", () => {
  it("refuses a page without data or with non-array data", async () => {
    for (const body of [{}, { data: "nope" }]) {
      setRespond(() => jsonResponse(body));
      const error = await fetchReportHistory("tok").catch((caught: unknown) => caught);
      expect((error as Error).message).toBe("The report history did not look as expected.");
    }
  });

  it("drops rows with missing ids, types, status or range fields, keeping valid rows", async () => {
    setRespond(() =>
      jsonResponse({
        data: [
          historyRow(),
          historyRow({ id: "" }),
          historyRow({ reportType: "" }),
          historyRow({ range: null }),
          historyRow({ range: { startDate: "2026-10-01" } }),
          null,
          "bad",
        ],
      }),
    );
    const rows = await fetchReportHistory("tok");
    expect(rows).toHaveLength(1);
    expect(rows[0]?.id).toBe("rep-1");
    const sent = sentRequests().at(-1);
    expect(sent?.url).toContain("/api/v1/reports");
    expect(sent?.url).not.toContain("limit=");
    expect(sent?.url).not.toContain("reportType=");
    expect(sent?.headers.get("authorization")).toBe("Bearer tok");
  });

  it("sends the reportType filter when provided and encodes it", async () => {
    setRespond(() => jsonResponse({ data: [] }));
    await fetchReportHistory("tok", undefined, "attendance_report");
    const sent = sentRequests().at(-1);
    expect(new URL(sent?.url ?? "").searchParams.get("reportType")).toBe("attendance_report");
  });

  it("keeps payslip-style null ranges and normalizes missing officeCount to null", async () => {
    setRespond(() =>
      jsonResponse({
        data: [
          historyRow({
            reportType: "payslip",
            range: { startDate: null, endDate: null },
            technicianCount: null,
            officeCount: 2,
          }),
          historyRow({ id: "bad-mixed", range: { startDate: "2026-10-01", endDate: null } }),
          historyRow({
            id: "bad-sparse-attendance",
            reportType: "attendance_report",
            range: { startDate: null, endDate: null },
          }),
        ],
      }),
    );
    const rows = await fetchReportHistory("tok");
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      id: "rep-1",
      reportType: "payslip",
      range: { startDate: null, endDate: null },
      officeCount: 2,
    });
  });
});

describe("retryReport", () => {
  it("posts to the encoded retry URL with no body or JSON content-type", async () => {
    setRespond(() => new Response(null, { status: 204 }));
    await retryReport("tok-owner", "rep/1");
    const sent = sentRequests().at(-1);
    expect(sent?.method).toBe("POST");
    expect(sent?.url).toContain("/api/v1/reports/rep%2F1/retry");
    expect(sent?.headers.get("authorization")).toBe("Bearer tok-owner");
    expect(sent?.headers.get("content-type")).toBeNull();
    expect(sent?.body).toBeUndefined();
  });
});

describe("requestReport", () => {
  it("posts the job-activity window with the technician scope when given", async () => {
    setRespond(() => jsonResponse({ id: "rep-1" }));
    await requestReport("technician_job_activity", {
      startDate: "2026-11-01",
      endDate: "2026-11-14",
      technicianIds: ["u-1", "u-2"],
    });
    const sent = sentRequests().at(-1);
    expect(sent?.url).toContain("/api/v1/reports");
    expect(sent?.headers.get("authorization")).toBe("Bearer tok-owner");
    expect(sent?.body).toEqual({
      reportType: "technician_job_activity",
      startDate: "2026-11-01",
      endDate: "2026-11-14",
      technicianIds: ["u-1", "u-2"],
    });
  });

  it("sends technicianIds and officeIds for an attendance report scope", async () => {
    setRespond(() => jsonResponse({ id: "rep-2" }));
    await requestReport("attendance_report", {
      startDate: "2026-11-01",
      endDate: "2026-11-14",
      technicianIds: ["u-1"],
      officeIds: ["o-1", "o-2"],
    });
    const sent = sentRequests().at(-1);
    expect(sent?.body).toEqual({
      reportType: "attendance_report",
      startDate: "2026-11-01",
      endDate: "2026-11-14",
      technicianIds: ["u-1"],
      officeIds: ["o-1", "o-2"],
    });
  });

  it("omits officeIds for an attendance report when not passed", async () => {
    setRespond(() => jsonResponse({ id: "rep-3" }));
    await requestReport("attendance_report", {
      startDate: "2026-11-01",
      endDate: "2026-11-14",
      technicianIds: [],
    });
    expect(sentRequests().at(-1)?.body).toEqual({
      reportType: "attendance_report",
      startDate: "2026-11-01",
      endDate: "2026-11-14",
      technicianIds: [],
    });
  });

  it("omits officeIds for a job report even when passed", async () => {
    setRespond(() => jsonResponse({ id: "rep-4" }));
    await requestReport("technician_job_activity", {
      startDate: "2026-11-01",
      endDate: "2026-11-14",
      technicianIds: [],
      officeIds: ["o-1"],
    });
    expect(sentRequests().at(-1)?.body).toEqual({
      reportType: "technician_job_activity",
      startDate: "2026-11-01",
      endDate: "2026-11-14",
      technicianIds: [],
    });
  });

  it.each([[{}], [{ id: "" }], [{ id: 7 }], [null]])(
    "refuses an ack without a real id: %p",
    async (ack) => {
      setRespond(() => jsonResponse(ack));
      const error = await requestReport("attendance_report", {
        startDate: "2026-11-01",
        endDate: "2026-11-14",
      }).catch((caught: unknown) => caught);
      expect((error as Error).message).toBe("The report service did not acknowledge the request.");
    },
  );

  it("sends a blank bearer when there is no saved session", async () => {
    clearSession();
    setRespond(() => jsonResponse({ id: "rep-3" }));
    await requestReport("attendance_report", { startDate: "2026-11-01", endDate: "2026-11-14" });
    expect(sentRequests().at(-1)?.headers.get("authorization")).toBe("Bearer ");
  });
});

describe("fetchReportStatus", () => {
  it("reads one report's status with the encoded id and saved token", async () => {
    setRespond(() => jsonResponse({ id: "rep/1", status: "ready", file: null }));
    const status = await fetchReportStatus("rep/1");
    expect(status.status).toBe("ready");
    const sent = sentRequests().at(-1);
    expect(sent?.url).toContain("/api/v1/reports/rep%2F1");
    expect(sent?.headers.get("authorization")).toBe("Bearer tok-owner");
  });
});
