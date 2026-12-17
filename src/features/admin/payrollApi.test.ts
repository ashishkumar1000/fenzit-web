import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { fetchPfExclusion, fetchTdsConfig } from "./payrollApi";
import { ApiError } from "../../services/api";
import {
  clearApiBase,
  installFetchMock,
  jsonResponse,
  restoreFetchMock,
  sentRequests,
  setRespond,
  useApiBase,
} from "../../testing/fetchMock";

// The statutory read wrappers: each is a plain GET with the bearer token and
// the user id URL-encoded so a crafted id cannot walk to another resource.
// A failed read surfaces as an ApiError for the caller's own degraded state.

beforeAll(() => useApiBase());
afterAll(() => clearApiBase());

beforeEach(() => installFetchMock());
afterEach(() => restoreFetchMock());

describe("payrollApi statutory reads", () => {
  it("fetches one employee's PF exclusion with the token and an encoded id", async () => {
    const view = { excluded: true, updatedAt: "2026-11-20T00:00:00Z" };
    setRespond(() => jsonResponse(view));

    const result = await fetchPfExclusion("tok-1", "u/../a b");

    expect(result).toEqual(view);
    const request = sentRequests()[0];
    expect(request?.method).toBe("GET");
    expect(request?.url).toContain("/api/v1/payroll/employees/u%2F..%2Fa%20b/pf-exclusion");
    expect(request?.headers.get("Authorization")).toBe("Bearer tok-1");
    expect(request?.body).toBeUndefined();
  });

  it("fetches the TDS config with the bearer token and no body", async () => {
    const config = {
      taxYear: "FY 2026-27",
      regime: "new regime",
      standardDeduction: "75000.00",
      slabs: [],
      rebate: {
        section: "157",
        threshold: 1200000,
        residentOnly: true,
        description: "up to ₹12,00,000",
      },
      cessRatePercent: 4,
    };
    setRespond(() => jsonResponse(config));

    const result = await fetchTdsConfig("tok-2");

    expect(result).toEqual(config);
    const request = sentRequests()[0];
    expect(request?.method).toBe("GET");
    expect(request?.url.endsWith("/api/v1/payroll/tds-config")).toBe(true);
    expect(request?.headers.get("Authorization")).toBe("Bearer tok-2");
  });

  it("surfaces a failed statutory read as an ApiError carrying the code", async () => {
    setRespond(() => jsonResponse({ error_code: "RESOURCE_NOT_FOUND" }, 404));

    let thrown: unknown;
    try {
      await fetchPfExclusion("tok-1", "u-a");
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(ApiError);
    expect((thrown as ApiError).status).toBe(404);
    expect((thrown as ApiError).errorCode).toBe("RESOURCE_NOT_FOUND");
  });
});
