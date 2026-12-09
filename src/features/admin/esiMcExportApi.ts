import { ApiError, FILE_TIMEOUT_MS } from "../../services/api";
import { getApiBaseUrl } from "../../config/env";

/**
 * The ESIC monthly-contribution (.xls) download. Binary, so unlike the JSON
 * payroll clients it reads the blob straight off the response; the row count
 * and the warnings ride response headers. Built by the BE from the month's
 * payslip snapshots — the web never recomputes either.
 */

export interface EsiMcExportFile {
  /** The .xls bytes, ready to hand to the browser's download. */
  blob: Blob;
  /** From `content-disposition`, else `esic-mc-<month>.xls`. */
  filename: string;
  /** People in the file (`x-esi-mc-rows`); null when the header is absent or
   *  unparseable, so the UI never states a count the BE did not send. */
  rows: number | null;
  /** The BE's plain-English notes about people left out. */
  warnings: string[];
}

const XLS_MIME = "application/vnd.ms-excel";

/** A filename from `content-disposition`; `filename*` (RFC 5987) wins. */
function filenameFrom(header: string | null, month: string): string {
  const fallback = `esic-mc-${month}.xls`;
  if (header === null) return fallback;
  const extended = /filename\*=UTF-8''([^;]+)/i.exec(header);
  if (extended !== null) {
    try {
      const name = decodeURIComponent(extended[1].trim());
      return name === "" ? fallback : name;
    } catch {
      return fallback;
    }
  }
  const plain = /filename="?([^";]+)"?/i.exec(header);
  const name = plain === null ? "" : plain[1].trim();
  return name === "" ? fallback : name;
}

/** `x-esi-mc-rows` as a non-negative whole number; null when it is absent or
 *  unparseable (missing means something between the BE and the browser broke,
 *  so 0 would be a fabricated count). */
function rowsFrom(header: string | null): number | null {
  const value = header?.trim() ?? "";
  if (!/^\d+$/.test(value)) return null;
  return Number(value);
}

/**
 * `x-esi-mc-warnings`: URI-encoded JSON array of strings. A missing, empty,
 * malformed or non-array value is an empty list — never a crash, because a
 * broken note header must not fail the file the owner came for.
 */
function warningsFrom(header: string | null): string[] {
  if (header === null || header === "") return [];
  try {
    const parsed: unknown = JSON.parse(decodeURIComponent(header));
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (warning): warning is string => typeof warning === "string" && warning !== "",
    );
  } catch {
    return [];
  }
}

/** GET /payroll/esi/mc-export?month=YYYY-MM — the month's ESIC upload sheet.
 *  A 200 that is not an Excel file (a proxy page, a stale gateway page) is
 *  refused, so the owner never saves junk with an .xls name. */
export async function downloadEsiMcExport(
  token: string,
  month: string,
  signal?: AbortSignal,
): Promise<EsiMcExportFile> {
  const timeout = AbortSignal.timeout(FILE_TIMEOUT_MS);
  const response = await fetch(
    `${getApiBaseUrl()}/api/v1/payroll/esi/mc-export?month=${encodeURIComponent(month)}`,
    {
      headers: { Authorization: `Bearer ${token}`, Accept: XLS_MIME },
      // The caller's cancel and the timeout both apply; `??` would drop the
      // timeout whenever a caller passed its own signal.
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    },
  );
  if (!response.ok) {
    let errorCode: string | undefined;
    try {
      const body: unknown = await response.json();
      if (typeof body === "object" && body !== null && "error_code" in body) {
        errorCode = String((body as { error_code: unknown }).error_code);
      }
    } catch {
      // A binary endpoint's failure may not be JSON — the status carries it.
    }
    throw new ApiError(response.status, `Request failed with status ${response.status}`, errorCode);
  }
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().includes("ms-excel")) {
    throw new ApiError(response.status, "The server did not return an Excel file.");
  }
  const blob = await response.blob();
  // A 200 with an empty body is not a usable sheet either (an empty 200 breaks
  // the API contract), and saving it would read as a successful download.
  if (blob.size === 0) {
    throw new ApiError(response.status, "The server did not return an Excel file.");
  }
  return {
    blob,
    filename: filenameFrom(response.headers.get("content-disposition"), month),
    rows: rowsFrom(response.headers.get("x-esi-mc-rows")),
    warnings: warningsFrom(response.headers.get("x-esi-mc-warnings")),
  };
}
