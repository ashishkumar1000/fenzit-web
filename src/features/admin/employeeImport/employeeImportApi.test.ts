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
  CSV_MIME,
  XLSX_MIME,
  commitImport,
  fetchBatch,
  fetchHistory,
  parseFile,
  undoImport,
  validateRows,
  type BatchStatusView,
  type ImportRow,
} from "./employeeImportApi";

// The JSON endpoints of the employee import client: parse flattening and
// content type, validate, commit's idempotency header, batch fetch encoding,
// history cursor encoding and undo's key. Each test pins the whole wire call.

const TOKEN = "tok-import";
const BATCH_ID = "11111111-1111-4111-8111-111111111111";
const ROWS: ImportRow[] = [{ rowNumber: 2, fullName: "Asha Rao", mobile: "9000000001" }];

beforeAll(() => useApiBase());
afterAll(() => clearApiBase());
beforeEach(() => installFetchMock());
afterEach(() => restoreFetchMock());

describe("parseFile: upload content type and flattening", () => {
  const wire = {
    rows: [
      { rowNumber: 2, values: { fullName: "Asha Rao", mobile: "9000000001" } },
      {
        rowNumber: 3,
        values: { fullName: "Bhim Sen", mobile: "9000000002" },
        numericColumns: ["mobile"],
      },
    ],
    results: [
      { rowNumber: 2, status: "ready", issues: [] },
      { rowNumber: 3, status: "warning", issues: [] },
    ],
    counts: { total: 2, ready: 1, warning: 1, error: 0 },
    ignoredColumns: ["Notes"],
  };

  it("posts the raw file with the content type from the extension, not file.type", async () => {
    setRespond(() => jsonResponse(wire));
    const file = new File(["name,mobile"], "Team.CSV", { type: "application/octet-stream" });
    const out = await parseFile(TOKEN, file);
    const [call] = sentRequests();
    expect(call.method).toBe("POST");
    expect(call.url).toBe("https://api.test.example/api/v1/members/import/parse");
    expect(call.headers.get("Authorization")).toBe(`Bearer ${TOKEN}`);
    expect(call.headers.get("Content-Type")).toBe(CSV_MIME);
    expect(call.body).toBe(file);
    expect(out.rows).toEqual([
      { fullName: "Asha Rao", mobile: "9000000001", rowNumber: 2, numericColumns: [] },
      { fullName: "Bhim Sen", mobile: "9000000002", rowNumber: 3, numericColumns: ["mobile"] },
    ]);
    expect(out.counts).toEqual(wire.counts);
    expect(out.ignoredColumns).toEqual(["Notes"]);
  });

  it("treats anything that does not end in .csv as .xlsx", async () => {
    setRespond(() => jsonResponse(wire));
    await parseFile(TOKEN, new File(["sheet"], "team.xlsx"));
    expect(sentRequests()[0].headers.get("Content-Type")).toBe(XLSX_MIME);
  });

  it("keeps the server's error_code on a failed parse", async () => {
    setRespond(() =>
      jsonResponse({ error_code: "VALIDATION_ERROR", message: "Sheet is out of date." }, 400),
    );
    let caught: unknown = null;
    try {
      await parseFile(TOKEN, new File(["x"], "team.xlsx"));
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(ApiError);
    expect((caught as ApiError).errorCode).toBe("VALIDATION_ERROR");
    expect((caught as ApiError).body).toEqual({
      error_code: "VALIDATION_ERROR",
      message: "Sheet is out of date.",
    });
  });
});

describe("validateRows, commit and history calls", () => {
  it("posts the row objects to validate with a JSON body", async () => {
    const out = { results: [], counts: { total: 0, ready: 0, warning: 0, error: 0 } };
    setRespond(() => jsonResponse(out));
    expect(await validateRows(TOKEN, ROWS)).toEqual(out);
    const [call] = sentRequests();
    expect(call.method).toBe("POST");
    expect(call.url).toBe("https://api.test.example/api/v1/members/import/validate");
    expect(call.headers.get("Content-Type")).toBe("application/json");
    expect(call.body).toEqual({ rows: ROWS });
  });

  it("commits with the idempotency key and the full body, mapping a refusal code", async () => {
    setRespond(() => jsonResponse({ batchId: "b-1", total: 1, pending: 1, skipped: 0 }));
    const started = await commitImport(
      TOKEN,
      { fileName: "team.xlsx", inviteMode: "later", rows: ROWS },
      "key-1",
    );
    expect(started).toEqual({ batchId: "b-1", total: 1, pending: 1, skipped: 0 });
    const [call] = sentRequests();
    expect(call.method).toBe("POST");
    expect(call.url).toBe("https://api.test.example/api/v1/members/import/commit");
    expect(call.headers.get("X-Idempotency-Key")).toBe("key-1");
    expect(call.headers.get("Content-Type")).toBe("application/json");
    expect(call.body).toEqual({ fileName: "team.xlsx", inviteMode: "later", rows: ROWS });

    installFetchMock();
    setRespond(() => jsonResponse({ error_code: "IMPORT_ALREADY_RUNNING", message: "busy" }, 409));
    let caught: unknown = null;
    try {
      await commitImport(TOKEN, { fileName: "team.xlsx", inviteMode: "now", rows: ROWS }, "key-2");
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(ApiError);
    expect((caught as ApiError).status).toBe(409);
    expect((caught as ApiError).errorCode).toBe("IMPORT_ALREADY_RUNNING");
  });

  it("encodes the batch id on fetch and returns the batch view", async () => {
    const batch: BatchStatusView = {
      batchId: BATCH_ID,
      status: "done",
      fileName: "team.xlsx",
      inviteMode: "now",
      total: 0,
      created: 0,
      failed: 0,
      skipped: 0,
      finishedAt: null,
      rows: [],
    };
    setRespond(() => jsonResponse(batch));
    expect(await fetchBatch(TOKEN, "id/with space")).toEqual(batch);
    const [call] = sentRequests();
    expect(call.method).toBe("GET");
    expect(call.url).toBe(
      "https://api.test.example/api/v1/members/import/batches/id%2Fwith%20space",
    );
    expect(call.headers.get("Authorization")).toBe(`Bearer ${TOKEN}`);
  });

  it("omits the cursor query on the first history page and encodes later cursors", async () => {
    setRespond(() => jsonResponse({ items: [], nextCursor: null }));
    await fetchHistory(TOKEN, null);
    expect(sentRequests()[0].url).toBe("https://api.test.example/api/v1/members/import/batches");

    installFetchMock();
    setRespond(() => jsonResponse({ items: [], nextCursor: null }));
    await fetchHistory(TOKEN, "b-2/next page");
    expect(sentRequests()[0].url).toBe(
      "https://api.test.example/api/v1/members/import/batches?cursor=b-2%2Fnext%20page",
    );
  });

  it("undoes with its own idempotency key, no body, and encodes the batch id", async () => {
    setRespond(() => jsonResponse({ batchId: BATCH_ID, removed: 3 }));
    const result = await undoImport(TOKEN, "id/with space", "undo-key");
    expect(result).toEqual({ batchId: BATCH_ID, removed: 3 });
    const [call] = sentRequests();
    expect(call.method).toBe("POST");
    expect(call.url).toBe(
      "https://api.test.example/api/v1/members/import/batches/id%2Fwith%20space/undo",
    );
    expect(call.headers.get("Authorization")).toBe(`Bearer ${TOKEN}`);
    expect(call.headers.get("X-Idempotency-Key")).toBe("undo-key");
    expect(call.body).toBeUndefined();
  });
});
