import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { ApiError } from "../../../services/api";
import {
  clearApiBase,
  installFetchMock,
  jsonResponse,
  restoreFetchMock,
  sentRequests,
  setRespond,
  useApiBase,
} from "../../../testing/fetchMock";
import {
  SLOW_TIMEOUT_MS,
  XLSX_MIME,
  downloadErrorRows,
  downloadFailedRows,
  downloadTemplate,
  type ImportRow,
} from "./employeeImportApi";

// The binary download routes (template, error rows, failed rows): the raw
// fetch's headers and method, plus every refusal path — a JSON error, a
// non-JSON gateway page, a 200 that is not a spreadsheet, a network failure,
// a caller abort and the client's own timeout.

const TOKEN = "tok-import";
const ROWS: ImportRow[] = [{ rowNumber: 2, fullName: "Asha Rao", mobile: "9000000001" }];

function xlsxResponse(body = "sheet"): Response {
  return new Response(new Blob([body]), {
    status: 200,
    headers: { "Content-Type": XLSX_MIME },
  });
}

beforeAll(() => useApiBase());
afterAll(() => clearApiBase());
beforeEach(() => installFetchMock());
afterEach(() => restoreFetchMock());

describe("fetchXlsx: downloads and refusals", () => {
  it("downloads the template with the token and the spreadsheet accept header", async () => {
    setRespond(() => xlsxResponse("template"));
    const blob = await downloadTemplate(TOKEN);
    expect(await blob.text()).toBe("template");
    const [call] = sentRequests();
    expect(call.method).toBe("GET");
    expect(call.url).toBe("https://api.test.example/api/v1/members/import/template");
    expect(call.headers.get("Authorization")).toBe(`Bearer ${TOKEN}`);
    expect(call.headers.get("Accept")).toBe(XLSX_MIME);
    expect(call.headers.get("Content-Type")).toBeNull();
    expect(call.body).toBeUndefined();
    expect(sentRequests()).toHaveLength(1);
  });

  it("downloads the error rows as a JSON POST", async () => {
    setRespond(() => xlsxResponse("errors"));
    const blob = await downloadErrorRows(TOKEN, ROWS);
    expect(await blob.text()).toBe("errors");
    const [call] = sentRequests();
    expect(call.method).toBe("POST");
    expect(call.url).toBe("https://api.test.example/api/v1/members/import/error-rows");
    expect(call.headers.get("Content-Type")).toBe("application/json");
    expect(call.headers.get("Authorization")).toBe(`Bearer ${TOKEN}`);
    expect(call.body).toEqual({ rows: ROWS });
  });

  it("downloads a batch's failed rows without accepting a JSON page", async () => {
    setRespond(() => xlsxResponse("failed"));
    await downloadFailedRows(TOKEN, "id/with space");
    const [call] = sentRequests();
    expect(call.method).toBe("GET");
    expect(call.url).toBe(
      "https://api.test.example/api/v1/members/import/batches/id%2Fwith%20space/failed-rows.xlsx",
    );
    expect(call.headers.get("Accept")).toBe(XLSX_MIME);
  });

  it("keeps the BE's error_code on a JSON failure and the status on a non-JSON one", async () => {
    setRespond(() => jsonResponse({ error_code: "VALIDATION_ERROR", message: "bad sheet" }, 422));
    let caught: unknown = null;
    try {
      await downloadTemplate(TOKEN);
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(ApiError);
    expect((caught as ApiError).status).toBe(422);
    expect((caught as ApiError).errorCode).toBe("VALIDATION_ERROR");

    installFetchMock();
    setRespond(() => new Response("<html>gateway</html>", { status: 502 }));
    caught = null;
    try {
      await downloadTemplate(TOKEN);
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(ApiError);
    expect((caught as ApiError).status).toBe(502);
    expect((caught as ApiError).errorCode).toBeUndefined();
  });

  it("refuses a 200 that is not a spreadsheet, so a proxy page is never saved as .xlsx", async () => {
    setRespond(() => new Response("<html>sign in</html>", { status: 200 }));
    let caught: unknown = null;
    try {
      await downloadTemplate(TOKEN);
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(ApiError);
    expect((caught as ApiError).status).toBe(200);
    expect((caught as ApiError).message).toBe(
      "We could not download the Excel file. Please try again.",
    );
  });

  it("maps a network failure to the plain connection sentence", async () => {
    setRespond(() => Promise.reject(new TypeError("Failed to fetch")));
    let caught: unknown = null;
    try {
      await downloadTemplate(TOKEN);
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(ApiError);
    expect((caught as ApiError).status).toBe(0);
    expect((caught as ApiError).message).toBe(
      "Could not connect to the server. Please check your internet connection and try again.",
    );
  });

  it("passes the caller's abort through as an abort, not a network failure", async () => {
    const controller = new AbortController();
    setRespond(() => {
      controller.abort();
      return Promise.reject(new DOMException("Aborted", "AbortError"));
    });
    let caught: unknown = null;
    try {
      await downloadTemplate(TOKEN, controller.signal);
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(DOMException);
    expect((caught as DOMException).name).toBe("AbortError");
    expect(caught).not.toBeInstanceOf(ApiError);
  });

  it("turns the client's own 60 second timeout into the timeout sentence", async () => {
    const realSetTimeout = globalThis.setTimeout;
    let releaseFetch: (error: unknown) => void = () => undefined;
    globalThis.setTimeout = ((...args: Parameters<typeof setTimeout>) => {
      const [handler, ms, ...rest] = args;
      return realSetTimeout(handler, ms === SLOW_TIMEOUT_MS ? 0 : ms, ...rest);
    }) as unknown as typeof setTimeout;
    try {
      setRespond(
        () =>
          new Promise<Response>((_resolve, reject) => {
            releaseFetch = reject;
          }),
      );
      const request = downloadTemplate(TOKEN);
      await new Promise((resolve) => realSetTimeout(resolve, 0));
      releaseFetch(new TypeError("Failed to fetch"));
      let caught: unknown = null;
      try {
        await request;
      } catch (error) {
        caught = error;
      }
      expect(caught).toBeInstanceOf(ApiError);
      expect((caught as ApiError).status).toBe(0);
      expect((caught as ApiError).message).toBe(
        "The server is taking too long to respond. Please try again.",
      );
    } finally {
      globalThis.setTimeout = realSetTimeout;
    }
  });
});
