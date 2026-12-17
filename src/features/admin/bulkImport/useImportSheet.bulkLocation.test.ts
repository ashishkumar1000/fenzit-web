import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { act, renderHook, waitFor } from "@testing-library/react";
import { clearSession, writeSession } from "../../../services/session";
import {
  clearApiBase,
  installFetchMock,
  jsonResponse,
  restoreFetchMock,
  sentRequests,
  setRespond,
  useApiBase,
} from "../../../testing/fetchMock";
import { useImportSheet } from "./useImportSheet";

// "Fetch all locations" runs lookups in bulk. One row whose lookup fails is
// marked failed on that row, counts toward the progress, and does not stop
// the others; the final check still runs over the settled rows.

const COMPANY = "11111111-2222-4333-8444-555555555555";
const ONE_ROW = "name,address,phone\nAsha,1 Park St,9876543210";

function pathOf(url: string): string {
  return new URL(url).pathname;
}

function callsTo(suffix: string) {
  return sentRequests().filter((request) => pathOf(request.url).endsWith(suffix));
}

beforeAll(() => useApiBase());
afterAll(() => clearApiBase());
beforeEach(() => {
  installFetchMock();
  writeSession({ token: "staff-token", name: null });
});
afterEach(() => {
  restoreFetchMock();
  clearSession();
  window.localStorage.clear();
});

describe("useImportSheet: Fetch all location failures", () => {
  it("marks a failed row with the ordinary error and still finishes the run with a re-check", async () => {
    setRespond((url) => {
      const path = pathOf(url);
      if (path.endsWith("/validate")) {
        const rows = (sentRequests().at(-1)?.body as { rows: unknown[] }).rows;
        return jsonResponse({
          rows: rows.map((_, rowIndex) => ({
            rowIndex,
            status: "valid",
            reasons: [],
            flags: ["no_map_pin"],
            existingCustomerId: null,
          })),
          summary: {
            total: rows.length,
            valid: rows.length,
            invalid: 0,
            willUpdateExisting: 0,
            noMapPin: rows.length,
          },
        });
      }
      if (path.endsWith("/geocode")) {
        return jsonResponse({ error_code: "INTERNAL_ERROR", message: "boom" }, 500);
      }
      return jsonResponse({}, 404);
    });
    const { result } = renderHook(() => useImportSheet(COMPANY));
    await act(async () => {
      await result.current.loadFile(new File([ONE_ROW], "sheet.csv"));
    });
    await waitFor(() => expect(result.current.checking).toBe(false));
    expect(callsTo("/validate")).toHaveLength(1);

    await act(async () => {
      await result.current.fetchAllLocations();
    });

    const row = result.current.sheet?.rows[0];
    expect(row?.geo).toBe("error");
    expect(row?.cells.latitude).toBe("");
    expect(row?.cells.longitude).toBe("");
    expect(result.current.bulkLocation).toBeNull();
    expect(callsTo("/geocode")).toHaveLength(1);
    expect(callsTo("/validate")).toHaveLength(2);
  });
});
