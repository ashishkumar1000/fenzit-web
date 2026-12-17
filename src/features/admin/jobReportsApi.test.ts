import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { fetchEmployeeReport, fetchOwnerExecReport, fetchOwnerReport } from "./jobReportsApi";
import {
  clearApiBase,
  installFetchMock,
  jsonResponse,
  restoreFetchMock,
  sentRequests,
  setRespond,
  useApiBase,
} from "../../testing/fetchMock";

// The report shape guards: the light owner report, the exec charts report and
// the employee report each reject malformed bodies loudly instead of letting
// the pages render undefined counts.

beforeAll(() => useApiBase());
afterAll(() => clearApiBase());
beforeEach(() => installFetchMock());
afterEach(() => restoreFetchMock());

const BAD = "The report response did not look as expected.";

function ownerBase(): Record<string, unknown> {
  return {
    range: { from: "2026-11-01", to: "2026-11-14" },
    headline: {
      employeeCreated: 1,
      employeeApproved: 1,
      employeeAutoApproved: 0,
      ownerCreated: 1,
    },
    pipeline: { pending: 2 },
  };
}

function execBase(): Record<string, unknown> {
  return {
    ...ownerBase(),
    trend: {
      buckets: [
        {
          from: "2026-11-01",
          to: "2026-11-07",
          employeeCreated: 1,
          employeeApproved: 0,
          employeeAutoApproved: 0,
          ownerCreated: 1,
        },
      ],
      turnaroundEfficiency: 0.5,
    },
    workforce: {
      buckets: [
        {
          from: "2026-11-01",
          to: "2026-11-07",
          totalEmployees: 4,
          activeEmployees: 3,
          pendingInvites: 1,
          needsApproval: 0,
        },
      ],
    },
  };
}

function employeeBase(): Record<string, unknown> {
  return {
    range: { from: "2026-11-01", to: "2026-11-14" },
    created: { created: 2, approved: 1, autoApproved: 0, rejected: 0, pending: 1, cancelled: 0 },
    approvalRate: null,
    averageMinutesToDecision: null,
    medianMinutesToDecision: null,
    assignedNow: 1,
    completedInRange: 2,
    rejectionReasons: [],
    rejectionReasonsTotal: 0,
  };
}

describe("fetchOwnerReport", () => {
  it("accepts a well-formed light report and sends the range query", async () => {
    setRespond(() => jsonResponse(ownerBase()));
    const report = await fetchOwnerReport("tok", { from: "2026-11-01", to: "2026-11-14" });
    expect(report.pipeline.pending).toBe(2);
    const sent = sentRequests().at(-1);
    expect(sent?.url).toContain("/api/v1/job-reports/owner?from=2026-11-01&to=2026-11-14");
    expect(sent?.headers.get("authorization")).toBe("Bearer tok");
  });

  it("rejects a missing pipeline pending count or malformed headline", async () => {
    for (const bad of [
      { ...ownerBase(), pipeline: {} },
      { ...ownerBase(), headline: { employeeCreated: 1 } },
      null,
    ]) {
      setRespond(() => jsonResponse(bad));
      const error = await fetchOwnerReport("tok", { from: "2026-11-01", to: "2026-11-14" }).catch(
        (caught: unknown) => caught,
      );
      expect((error as Error).message).toBe(BAD);
    }
  });
});

describe("fetchOwnerExecReport", () => {
  it("accepts a well-formed exec report and asks for charts=true", async () => {
    setRespond(() => jsonResponse(execBase()));
    const report = await fetchOwnerExecReport("tok", { from: "2026-11-01", to: "2026-11-14" });
    expect(report.trend.buckets).toHaveLength(1);
    expect(sentRequests().at(-1)?.url).toContain("charts=true");
  });

  it("rejects an invalid turnaround efficiency value", async () => {
    setRespond(() => {
      const body = execBase();
      (body.trend as Record<string, unknown>).turnaroundEfficiency = "half";
      return jsonResponse(body);
    });
    const error = await fetchOwnerExecReport("tok", {
      from: "2026-11-01",
      to: "2026-11-14",
    }).catch((caught: unknown) => caught);
    expect((error as Error).message).toBe(BAD);
  });

  it("rejects a malformed trend or workforce bucket", async () => {
    for (const mutate of [
      (body: Record<string, unknown>) => {
        (body.trend as Record<string, unknown>).buckets = [{ from: "x", to: "y" }];
      },
      (body: Record<string, unknown>) => {
        (body.workforce as Record<string, unknown>).buckets = [{}];
      },
      (body: Record<string, unknown>) => {
        body.workforce = { buckets: "none" };
      },
    ]) {
      setRespond(() => {
        const body = execBase();
        mutate(body);
        return jsonResponse(body);
      });
      const error = await fetchOwnerExecReport("tok", {
        from: "2026-11-01",
        to: "2026-11-14",
      }).catch((caught: unknown) => caught);
      expect((error as Error).message).toBe(BAD);
    }
  });
});

describe("fetchEmployeeReport", () => {
  it("accepts a well-formed employee report with nullable rates", async () => {
    setRespond(() => jsonResponse(employeeBase()));
    const report = await fetchEmployeeReport("tok", { from: "2026-11-01", to: "2026-11-14" });
    expect(report.created.created).toBe(2);
    expect(sentRequests().at(-1)?.url).toContain(
      "/api/v1/job-reports/employee?from=2026-11-01&to=2026-11-14",
    );
  });

  it("rejects a missing assignedNow count and a non-array rejectionReasons list", async () => {
    for (const bad of [
      { ...employeeBase(), assignedNow: undefined },
      { ...employeeBase(), completedInRange: null },
      { ...employeeBase(), rejectionReasons: null },
      { ...employeeBase(), created: { created: 1 } },
    ]) {
      setRespond(() => jsonResponse(bad));
      const error = await fetchEmployeeReport("tok", {
        from: "2026-11-01",
        to: "2026-11-14",
      }).catch((caught: unknown) => caught);
      expect((error as Error).message).toBe(BAD);
    }
  });
});
