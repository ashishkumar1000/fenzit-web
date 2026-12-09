// Employee bulk import: the browser's calls to fenzit-be (plan 8, P9).
// Every call goes through apiFetch, so each one has a timeout and error codes.
// Binary files (template, error rows) use fetchXlsx, which checks the type.

import { getApiBaseUrl } from "../../../config/env";
import { ApiError, apiFetch, createApiFetch } from "../../../services/api";

const BASE = "/api/v1/members/import";
export const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
export const CSV_MIME = "text/csv";
/** Parse and commit can take a while on a 500-row file. */
export const SLOW_TIMEOUT_MS = 60_000;
const slowFetch = createApiFetch({ timeoutMs: SLOW_TIMEOUT_MS });

/** One row of the review screen. `rowNumber` is the stable id from the sheet. */
export type ImportRow = {
  rowNumber: number;
  /** Catalogue keys that were number cells in the sheet (a fix removes one). */
  numericColumns?: string[];
  fullName?: string;
  mobile?: string;
  role?: string;
  reportsTo?: string;
  skills?: string;
  employeeCode?: string;
  designation?: string;
  department?: string;
  dateOfJoining?: string;
  office?: string;
  dateOfBirth?: string;
  fathersName?: string;
  mothersName?: string;
  spousesName?: string;
  pan?: string;
  uan?: string;
  esiNumber?: string;
  pfAccount?: string;
  bankAccount?: string;
  ifsc?: string;
  bankName?: string;
};

export type IssueLevel = "error" | "warning";
export type RowIssue = { column: string; level: IssueLevel; message: string };
export type RowStatus = "ready" | "warning" | "error";
export type RowResult = { rowNumber: number; status: RowStatus; issues: RowIssue[] };
export type ImportCounts = { total: number; ready: number; warning: number; error: number };
export type ValidationOutput = { results: RowResult[]; counts: ImportCounts };
/** The parse route's row: the cell text sits under `values` (the server's ParsedRow). */
type ParsedRowWire = {
  rowNumber: number;
  values: Partial<Record<Exclude<keyof ImportRow, "rowNumber">, string>>;
  numericColumns?: string[];
};
type ParseWire = ValidationOutput & { rows: ParsedRowWire[]; ignoredColumns: string[] };

export type ParseOutput = ValidationOutput & { rows: ImportRow[]; ignoredColumns: string[] };

/** One signal that aborts when either does. AbortSignal.any is missing before Safari 17.4. */
function linkSignals(a: AbortSignal, b: AbortSignal): AbortSignal {
  if ("any" in AbortSignal) return AbortSignal.any([a, b]);
  const linked = new AbortController();
  for (const s of [a, b]) {
    if (s.aborted) linked.abort();
    else s.addEventListener("abort", () => linked.abort(), { once: true });
  }
  return linked.signal;
}

/** Template download: an .xlsx. Anything else (a proxy page, a JSON error) is refused. */
export async function fetchXlsx(
  method: "GET" | "POST",
  path: string,
  token: string,
  options: { body?: BodyInit; contentType?: string; signal?: AbortSignal } = {},
): Promise<Blob> {
  const headers: Record<string, string> = { Authorization: `Bearer ${token}`, Accept: XLSX_MIME };
  if (options.contentType !== undefined) headers["Content-Type"] = options.contentType;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), SLOW_TIMEOUT_MS);
  const signal = options.signal
    ? linkSignals(options.signal, controller.signal)
    : controller.signal;
  try {
    const response = await fetch(`${getApiBaseUrl()}${BASE}${path}`, {
      method,
      headers,
      body: options.body,
      signal,
    });
    if (!response.ok) {
      let errorCode: string | undefined;
      try {
        const body: unknown = await response.json();
        if (typeof body === "object" && body !== null && "error_code" in body) {
          errorCode = String((body as { error_code: unknown }).error_code);
        }
      } catch {
        // A binary endpoint's failure may not be JSON; the status carries it.
      }
      throw new ApiError(
        response.status,
        `Request failed with status ${response.status}`,
        errorCode,
      );
    }
    const type = response.headers.get("content-type") ?? "";
    if (!type.includes("spreadsheetml.sheet")) {
      throw new ApiError(
        response.status,
        "We could not download the Excel file. Please try again.",
      );
    }
    return await response.blob();
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (options.signal?.aborted) throw error;
    throw new ApiError(
      0,
      controller.signal.aborted
        ? "The server is taking too long to respond. Please try again."
        : "Could not connect to the server. Please check your internet connection and try again.",
    );
  } finally {
    clearTimeout(timer);
  }
}

export function downloadTemplate(token: string, signal?: AbortSignal): Promise<Blob> {
  return fetchXlsx("GET", "/template", token, { signal });
}

/** Posts the raw file. The content type comes from the file extension, not file.type (P9). */
export async function parseFile(
  token: string,
  file: File,
  signal?: AbortSignal,
): Promise<ParseOutput> {
  const contentType = file.name.toLowerCase().endsWith(".csv") ? CSV_MIME : XLSX_MIME;
  const wire = await slowFetch<ParseWire>(`${BASE}/parse`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": contentType },
    body: file,
    signal,
  });
  // Flatten at the boundary: the screen works on one flat row per employee.
  return {
    ...wire,
    rows: wire.rows.map((r) => ({
      ...r.values,
      rowNumber: r.rowNumber,
      numericColumns: r.numericColumns ?? [],
    })),
  };
}

/** Re-checks the rows the screen holds after a fix or a removal. */
export function validateRows(
  token: string,
  rows: ImportRow[],
  signal?: AbortSignal,
): Promise<ValidationOutput> {
  return apiFetch<ValidationOutput>(`${BASE}/validate`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ rows }),
    signal,
  });
}

/** The rows still in error as an .xlsx with an Issue column. Nothing is saved. */
export function downloadErrorRows(
  token: string,
  rows: ImportRow[],
  signal?: AbortSignal,
): Promise<Blob> {
  return fetchXlsx("POST", "/error-rows", token, {
    body: JSON.stringify({ rows }),
    contentType: "application/json",
    signal,
  });
}

// ---- Story 9: confirm, progress, result, history and undo -------------------

export type InviteMode = "now" | "later";
export type BatchStatus = "running" | "done" | "interrupted" | "undone";

export type CommitStarted = { batchId: string; total: number; pending: number; skipped: number };

export type BatchRow = {
  rowNumber: number;
  name: string | null;
  status: "pending" | "created" | "skipped" | "failed";
  issue: string | null;
  smsStatus:
    | "pending"
    | "sent"
    | "failed"
    | "not_sent"
    | "not_configured"
    | "refused_cap"
    | "skipped_active"
    | "skipped_dev_client"
    | null;
};

export type BatchStatusView = {
  batchId: string;
  status: BatchStatus;
  fileName: string;
  inviteMode: InviteMode;
  total: number;
  created: number;
  failed: number;
  skipped: number;
  finishedAt: string | null;
  rows: BatchRow[];
};

export type HistoryItem = {
  batchId: string;
  fileName: string;
  createdByName: string;
  createdAt: string;
  status: BatchStatus;
  total: number;
  created: number;
  failed: number;
  skipped: number;
  undoneAt: string | null;
  undoneByName?: string | null;
};
export type HistoryPage = { items: HistoryItem[]; nextCursor: string | null };
export type UndoResult = { batchId: string; removed: number };
export type UndoBlocker = { name: string; reason: string };

/** Starts the import. The key is one per confirm attempt, reused on retry (story 9 P1). */
export function commitImport(
  token: string,
  body: { fileName: string; inviteMode: InviteMode; rows: ImportRow[] },
  idempotencyKey: string,
  signal?: AbortSignal,
): Promise<CommitStarted> {
  return slowFetch<CommitStarted>(`${BASE}/commit`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      "X-Idempotency-Key": idempotencyKey,
    },
    body: JSON.stringify(body),
    signal,
  });
}

export function fetchBatch(
  token: string,
  batchId: string,
  signal?: AbortSignal,
): Promise<BatchStatusView> {
  return apiFetch<BatchStatusView>(`${BASE}/batches/${encodeURIComponent(batchId)}`, {
    headers: { Authorization: `Bearer ${token}` },
    signal,
  });
}

export function fetchHistory(
  token: string,
  cursor: string | null,
  signal?: AbortSignal,
): Promise<HistoryPage> {
  const qs = cursor === null ? "" : `?cursor=${encodeURIComponent(cursor)}`;
  return apiFetch<HistoryPage>(`${BASE}/batches${qs}`, {
    headers: { Authorization: `Bearer ${token}` },
    signal,
  });
}

/** Undo removes the people an import added. Its own key, reused on retry. */
export function undoImport(
  token: string,
  batchId: string,
  idempotencyKey: string,
  signal?: AbortSignal,
): Promise<UndoResult> {
  return slowFetch<UndoResult>(`${BASE}/batches/${encodeURIComponent(batchId)}/undo`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "X-Idempotency-Key": idempotencyKey },
    signal,
  });
}

/** The failed rows of one batch as an .xlsx (not an upload template). */
export function downloadFailedRows(
  token: string,
  batchId: string,
  signal?: AbortSignal,
): Promise<Blob> {
  return fetchXlsx("GET", `/batches/${encodeURIComponent(batchId)}/failed-rows.xlsx`, token, {
    signal,
  });
}
