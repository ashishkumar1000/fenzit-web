import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { act, renderHook } from "@testing-library/react";
import {
  clearApiBase,
  installFetchMock,
  jsonResponse,
  restoreFetchMock,
  sentRequests,
  setRespond,
  useApiBase,
} from "../../../testing/fetchMock";
import { useEmployeeImport } from "./useEmployeeImport";

// The review's checks are debounced, so one can still be waiting when the
// screen goes away. It must not follow the user to the next page.

function validateCalls(): number {
  return sentRequests().filter((r) => r.url.endsWith("/api/v1/members/import/validate")).length;
}

async function settle(ms = 400): Promise<void> {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms));
  });
}

beforeAll(() => {
  useApiBase();
});

afterAll(() => {
  clearApiBase();
});

beforeEach(() => {
  installFetchMock();
  setRespond(() =>
    jsonResponse({
      results: [{ rowNumber: 2, status: "ready", issues: [] }],
      counts: { total: 1, ready: 1, warning: 0, error: 0 },
    }),
  );
});

afterEach(() => {
  restoreFetchMock();
});

describe("useEmployeeImport", () => {
  it("asks the server once, after the debounce, for an edited cell", async () => {
    const { result } = renderHook(() => useEmployeeImport("tok-1"));

    act(() => {
      result.current.editCell(2, "mobile", "9000000099");
    });
    expect(validateCalls()).toBe(0);

    await settle();
    expect(validateCalls()).toBe(1);
  });

  it("drops a pending check when the screen goes away", async () => {
    const view = renderHook(() => useEmployeeImport("tok-1"));
    act(() => {
      view.result.current.editCell(2, "mobile", "9000000099");
    });

    view.unmount();
    await settle();
    expect(validateCalls()).toBe(0);
  });

  it("restoring a removed row puts it back in its place and re-checks every row", async () => {
    const { result } = renderHook(() => useEmployeeImport("tok-1"));
    const rows = [
      { rowNumber: 2, fullName: "Asha Rao", mobile: "9000000001" },
      { rowNumber: 3, fullName: "Bhim Sen", mobile: "9000000002" },
      { rowNumber: 4, fullName: "Cara Das", mobile: "9000000003" },
    ];
    const results = rows.map((row) => ({
      rowNumber: row.rowNumber,
      status: "ready" as const,
      issues: [],
    }));
    act(() => {
      result.current.loadParsed("team.xlsx", {
        rows,
        results,
        counts: { total: 3, ready: 3, warning: 0, error: 0 },
        ignoredColumns: [],
      });
    });
    act(() => {
      result.current.removeRow(3);
    });
    expect(result.current.state.rows.map((row) => row.rowNumber)).toEqual([2, 4]);
    act(() => {
      result.current.restoreRow();
    });
    expect(result.current.state.rows.map((row) => row.rowNumber)).toEqual([2, 3, 4]);
    await settle();
    expect(validateCalls()).toBe(1);
    const call = sentRequests().filter((r) => r.url.endsWith("/validate"))[0];
    const sentRows = (call.body as { rows: Array<{ rowNumber: number }> }).rows;
    expect(sentRows.map((r) => r.rowNumber)).toEqual([2, 3, 4]);
  });

  it("restoring when nothing was removed changes nothing and sends no check", async () => {
    const { result } = renderHook(() => useEmployeeImport("tok-1"));
    act(() => {
      result.current.restoreRow();
    });
    await settle();
    expect(validateCalls()).toBe(0);
    expect(result.current.state.rows).toEqual([]);
  });
});
