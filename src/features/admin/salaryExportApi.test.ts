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
import { downloadSalaryExport } from "./salaryExportApi";

// The salary workbook download: RFC 5987 filename parsing with safe
// fallbacks, the xlsx content-type and non-empty-body guards, and error body
// mapping for JSON and non-JSON failures.

const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

function xlsxResponse(
  over: {
    status?: number;
    body?: BodyInit;
    contentType?: string | null;
    disposition?: string | null;
  } = {},
): Response {
  const headers = new Headers();
  if (over.contentType !== null) headers.set("content-type", over.contentType ?? XLSX_MIME);
  if (over.disposition !== null && over.disposition !== undefined) {
    headers.set("content-disposition", over.disposition);
  }
  return new Response(over.body ?? new Uint8Array([0x50, 0x4b, 0x03, 0x04]), {
    status: over.status ?? 200,
    headers,
  });
}

beforeAll(() => useApiBase());
afterAll(() => clearApiBase());
beforeEach(() => installFetchMock());
afterEach(() => restoreFetchMock());

describe("downloadSalaryExport", () => {
  it("requests the encoded month with bearer and xlsx accept, returning blob and filename", async () => {
    setRespond(() =>
      xlsxResponse({ disposition: 'attachment; filename="salary-november-2026.xlsx"' }),
    );
    const file = await downloadSalaryExport("tok-1", "2026-11");
    expect(file.filename).toBe("salary-november-2026.xlsx");
    expect(new Uint8Array(await file.blob.arrayBuffer())).toEqual(
      new Uint8Array([0x50, 0x4b, 0x03, 0x04]),
    );
    const sent = sentRequests().at(-1);
    expect(sent?.url).toContain("/api/v1/payroll/payslips/export?month=2026-11");
    expect(sent?.headers.get("authorization")).toBe("Bearer tok-1");
    expect(sent?.headers.get("accept")).toBe(XLSX_MIME);
  });

  it("prefers a decoded RFC 5987 filename and falls back for empty/malformed/plain-missing names", async () => {
    const cases: Array<[string | null, string]> = [
      ["attachment; filename*=UTF-8''Salary%20Nov%202026.xlsx", "Salary Nov 2026.xlsx"],
      ["attachment; filename*=UTF-8''%E0%A4%A.xlsx", "salary-2026-11.xlsx"],
      ["attachment; filename*=UTF-8''", "salary-2026-11.xlsx"],
      ['attachment; filename=""', "salary-2026-11.xlsx"],
      ["attachment", "salary-2026-11.xlsx"],
      [null, "salary-2026-11.xlsx"],
    ];
    for (const [disposition, expected] of cases) {
      setRespond(() => xlsxResponse({ disposition }));
      expect((await downloadSalaryExport("tok", "2026-11")).filename).toBe(expected);
    }
  });

  it("refuses a non-xlsx 200 and an empty xlsx 200", async () => {
    setRespond(() => xlsxResponse({ contentType: "text/html", body: "<html>proxy</html>" }));
    let error = await downloadSalaryExport("tok", "2026-11").catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).message).toBe("The server did not return an Excel file.");

    setRespond(() => xlsxResponse({ body: new Uint8Array() }));
    error = await downloadSalaryExport("tok", "2026-11").catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).message).toBe("The server did not return an Excel file.");
  });

  it("carries error_code from a JSON failure and keeps the status on a non-JSON failure", async () => {
    setRespond(() => jsonResponse({ error_code: "PAYROLL_MONTH_NOT_ENDED", message: "x" }, 422));
    let error = await downloadSalaryExport("tok", "2026-11").catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).status).toBe(422);
    expect((error as ApiError).errorCode).toBe("PAYROLL_MONTH_NOT_ENDED");

    setRespond(
      () =>
        new Response("<html>gateway</html>", {
          status: 502,
          headers: { "content-type": "text/html" },
        }),
    );
    error = await downloadSalaryExport("tok", "2026-11").catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).status).toBe(502);
    expect((error as ApiError).errorCode).toBeUndefined();
  });
});
