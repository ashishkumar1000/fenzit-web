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
import { downloadEsiMcExport } from "./esiMcExportApi";

const XLS_MIME = "application/vnd.ms-excel";

/** A file response with the headers the BE sends, sparsely overridable. */
function xlsResponse(
  over: {
    status?: number;
    body?: BodyInit;
    contentType?: string | null;
    headers?: Record<string, string>;
  } = {},
): Response {
  const headers = new Headers();
  if (over.contentType !== null) headers.set("content-type", over.contentType ?? XLS_MIME);
  for (const [name, value] of Object.entries(over.headers ?? {})) headers.set(name, value);
  return new Response(over.body ?? new Uint8Array([0x50, 0x4b, 0x03, 0x04]), {
    status: over.status ?? 200,
    headers,
  });
}

function warningsHeader(warnings: unknown): string {
  return encodeURIComponent(JSON.stringify(warnings));
}

beforeAll(() => useApiBase());
afterAll(() => clearApiBase());
beforeEach(() => installFetchMock());
afterEach(() => restoreFetchMock());

describe("downloadEsiMcExport", () => {
  it("returns the file with its row count, warnings and filename", async () => {
    const warnings = [
      "Left out — ESI number is not 10 digits: Asha V",
      "Not in the file — no paid days this month: Bunty R",
    ];
    setRespond(() =>
      xlsResponse({
        body: new Uint8Array([0x01, 0x02, 0x03, 0x04]),
        headers: {
          "content-disposition": 'attachment; filename="ESIC-MC-Nov-2026.xls"',
          "x-esi-mc-rows": "3",
          "x-esi-mc-warnings": warningsHeader(warnings),
        },
      }),
    );

    const file = await downloadEsiMcExport("tok-1", "2026-11");

    expect(file.rows).toBe(3);
    expect(file.warnings).toEqual(warnings);
    expect(file.filename).toBe("ESIC-MC-Nov-2026.xls");
    expect(new Uint8Array(await file.blob.arrayBuffer())).toEqual(
      new Uint8Array([0x01, 0x02, 0x03, 0x04]),
    );
  });

  it("asks the payroll export for the chosen month with the bearer token", async () => {
    setRespond(() => xlsResponse());
    await downloadEsiMcExport("tok-9", "2026-10");

    const sent = sentRequests().at(-1);
    expect(sent?.url).toContain("/api/v1/payroll/esi/mc-export?month=2026-10");
    expect(sent?.headers.get("authorization")).toBe("Bearer tok-9");
    expect(sent?.headers.get("accept")).toContain("ms-excel");
  });

  it("treats a missing warnings header as no warnings", async () => {
    setRespond(() => xlsResponse({ headers: { "x-esi-mc-rows": "1" } }));
    expect((await downloadEsiMcExport("tok", "2026-11")).warnings).toEqual([]);
  });

  it("treats an empty warnings header as no warnings", async () => {
    setRespond(() => xlsResponse({ headers: { "x-esi-mc-rows": "1", "x-esi-mc-warnings": "" } }));
    expect((await downloadEsiMcExport("tok", "2026-11")).warnings).toEqual([]);
  });

  it("treats malformed warnings JSON as no warnings, without throwing", async () => {
    setRespond(() =>
      xlsResponse({
        headers: { "x-esi-mc-warnings": encodeURIComponent("not json at all") },
      }),
    );
    const file = await downloadEsiMcExport("tok", "2026-11");
    expect(file.warnings).toEqual([]);
    expect(file.rows).toBeNull();
  });

  it("treats malformed percent-encoding as no warnings, without throwing", async () => {
    setRespond(() => xlsResponse({ headers: { "x-esi-mc-warnings": "%E0%A4%A" } }));
    expect((await downloadEsiMcExport("tok", "2026-11")).warnings).toEqual([]);
  });

  it("treats a non-array warnings value as no warnings", async () => {
    setRespond(() =>
      xlsResponse({ headers: { "x-esi-mc-warnings": warningsHeader({ who: "Asha" }) } }),
    );
    expect((await downloadEsiMcExport("tok", "2026-11")).warnings).toEqual([]);
  });

  it("keeps only the string warnings", async () => {
    setRespond(() =>
      xlsResponse({
        headers: { "x-esi-mc-warnings": warningsHeader(["Asha V", 7, null, "", "Bunty R"]) },
      }),
    );
    expect((await downloadEsiMcExport("tok", "2026-11")).warnings).toEqual(["Asha V", "Bunty R"]);
  });

  it("reads an RFC 5987 filename and falls back when it is absent", async () => {
    setRespond(() =>
      xlsResponse({
        headers: {
          "content-disposition": "attachment; filename*=UTF-8''ESIC%20MC%20Sep%202026.xls",
        },
      }),
    );
    expect((await downloadEsiMcExport("tok", "2026-09")).filename).toBe("ESIC MC Sep 2026.xls");

    setRespond(() => xlsResponse());
    expect((await downloadEsiMcExport("tok", "2026-08")).filename).toBe("esic-mc-2026-08.xls");
  });

  it("falls back when the content-disposition name is empty", async () => {
    setRespond(() =>
      xlsResponse({ headers: { "content-disposition": 'attachment; filename=""' } }),
    );
    expect((await downloadEsiMcExport("tok", "2026-07")).filename).toBe("esic-mc-2026-07.xls");
  });

  it("returns a null row count when the header is missing or malformed", async () => {
    setRespond(() => xlsResponse());
    expect((await downloadEsiMcExport("tok", "2026-11")).rows).toBeNull();

    setRespond(() => xlsResponse({ headers: { "x-esi-mc-rows": "many" } }));
    expect((await downloadEsiMcExport("tok", "2026-11")).rows).toBeNull();
  });

  it("refuses a 200 with an empty body", async () => {
    setRespond(() => xlsResponse({ body: new Uint8Array() }));

    const error = await downloadEsiMcExport("tok", "2026-11").catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).status).toBe(200);
  });

  it("refuses a 200 that is not an Excel file", async () => {
    setRespond(() =>
      xlsResponse({ contentType: "text/html; charset=utf-8", body: "<html>proxy</html>" }),
    );

    const error = await downloadEsiMcExport("tok", "2026-11").catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).status).toBe(200);
  });

  it.each([
    [404, "RESOURCE_NOT_FOUND"],
    [422, "VALIDATION_ERROR"],
    [403, "FORBIDDEN"],
  ])("surfaces a %d as an ApiError with its error code", async (status, errorCode) => {
    setRespond(() => jsonResponse({ error_code: errorCode, message: "refused" }, status));

    const error = await downloadEsiMcExport("tok", "2026-11").catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).status).toBe(status);
    expect((error as ApiError).errorCode).toBe(errorCode);
  });

  it("falls back to the month filename when the extended filename cannot be decoded", async () => {
    setRespond(() =>
      xlsResponse({
        headers: { "content-disposition": "attachment; filename*=UTF-8''%E0%A4%A.xls" },
      }),
    );
    expect((await downloadEsiMcExport("tok", "2026-06")).filename).toBe("esic-mc-2026-06.xls");
  });

  it("keeps the status when an error response body is not JSON", async () => {
    setRespond(
      () =>
        new Response("<html>bad gateway</html>", {
          status: 502,
          headers: { "content-type": "text/html" },
        }),
    );
    const error = await downloadEsiMcExport("tok", "2026-11").catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).status).toBe(502);
    expect((error as ApiError).errorCode).toBeUndefined();
  });
});
