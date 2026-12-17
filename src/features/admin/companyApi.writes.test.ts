import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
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
import { createCustomer, downloadHolidayTemplate } from "./companyApi";

// Binary holiday-template download contract: bearer + xlsx accept, a real
// spreadsheet content type, an error body's error_code surfaced on failure,
// and a non-JSON failure still surfacing its status.

const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

function templateResponse(over: { status?: number; contentType?: string | null } = {}): Response {
  const headers = new Headers();
  if (over.contentType !== null) headers.set("content-type", over.contentType ?? XLSX_MIME);
  return new Response(new Uint8Array([0x50, 0x4b, 0x03, 0x04]), {
    status: over.status ?? 200,
    headers,
  });
}

beforeAll(() => useApiBase());
afterAll(() => clearApiBase());
beforeEach(() => installFetchMock());
afterEach(() => restoreFetchMock());

describe("downloadHolidayTemplate", () => {
  it("requests the template with the bearer token and xlsx accept, returning the blob", async () => {
    setRespond(() => templateResponse());
    const blob = await downloadHolidayTemplate("tok-1");
    expect(new Uint8Array(await blob.arrayBuffer())).toEqual(
      new Uint8Array([0x50, 0x4b, 0x03, 0x04]),
    );
    const sent = sentRequests().at(-1);
    expect(sent?.url).toContain("/api/v1/attendance/holidays/bulk-template");
    expect(sent?.headers.get("authorization")).toBe("Bearer tok-1");
    expect(sent?.headers.get("accept")).toBe(XLSX_MIME);
  });

  it("refuses a 200 that is not a spreadsheet", async () => {
    setRespond(() => templateResponse({ contentType: "text/html" }));
    const error = await downloadHolidayTemplate("tok").catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).status).toBe(200);
    expect((error as ApiError).message).toBe(
      "We could not download the Excel file. Please try again.",
    );
  });

  it("carries a JSON error_code on the ApiError", async () => {
    setRespond(() => jsonResponse({ error_code: "FORBIDDEN", message: "staff only" }, 403));
    const error = await downloadHolidayTemplate("tok").catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).status).toBe(403);
    expect((error as ApiError).errorCode).toBe("FORBIDDEN");
  });

  it("keeps the status when a failure body is not JSON", async () => {
    setRespond(
      () =>
        new Response("<html>gateway</html>", {
          status: 502,
          headers: { "content-type": "text/html" },
        }),
    );
    const error = await downloadHolidayTemplate("tok").catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).status).toBe(502);
    expect((error as ApiError).errorCode).toBeUndefined();
  });
});

describe("createCustomer", () => {
  it("posts the body to /customers with bearer and JSON content type", async () => {
    setRespond((url) =>
      url.endsWith("/api/v1/customers")
        ? jsonResponse({ id: "c-1", name: "Asha", customerCode: "CST-1" })
        : jsonResponse({}),
    );
    const result = await createCustomer("tok-1", {
      name: "Asha",
      countryCode: "+91",
      phoneNumber: "9876543210",
    });
    expect(result.customerCode).toBe("CST-1");
    const sent = sentRequests().at(-1);
    expect(sent?.method).toBe("POST");
    expect(sent?.url).toEndWith("/api/v1/customers");
    expect(sent?.headers.get("authorization")).toBe("Bearer tok-1");
    expect(sent?.headers.get("content-type")).toBe("application/json");
    expect(sent?.body).toEqual({
      name: "Asha",
      countryCode: "+91",
      phoneNumber: "9876543210",
    });
  });
});
