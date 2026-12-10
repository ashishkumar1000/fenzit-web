import { ApiError, FILE_TIMEOUT_MS } from "../../services/api";
import { getApiBaseUrl } from "../../config/env";

/**
 * The month's salary data workbook (.xlsx) — every saved payslip, built by
 * the BE from the snapshots so the file matches what the employees were
 * given. Binary, so it reads the blob straight off the response.
 */

export interface SalaryExportFile {
  /** The .xlsx bytes, ready for the browser's download. */
  blob: Blob;
  /** From `content-disposition`, else `salary-<month>.xlsx`. */
  filename: string;
}

const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

/** A filename from `content-disposition`; `filename*` (RFC 5987) wins. */
function filenameFrom(header: string | null, month: string): string {
  const fallback = `salary-${month}.xlsx`;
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

/** GET /payroll/payslips/export?month=YYYY-MM — the month's salary workbook.
 *  A 200 that is not an Excel file (a proxy page, a stale gateway page) is
 *  refused, so the owner never saves junk with an .xlsx name. */
export async function downloadSalaryExport(
  token: string,
  month: string,
  signal?: AbortSignal,
): Promise<SalaryExportFile> {
  const timeout = AbortSignal.timeout(FILE_TIMEOUT_MS);
  const response = await fetch(
    `${getApiBaseUrl()}/api/v1/payroll/payslips/export?month=${encodeURIComponent(month)}`,
    {
      headers: { Authorization: `Bearer ${token}`, Accept: XLSX_MIME },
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
  if (!contentType.toLowerCase().includes("spreadsheetml")) {
    throw new ApiError(response.status, "The server did not return an Excel file.");
  }
  const blob = await response.blob();
  // A 200 with an empty body is not a usable file either (an empty 200
  // breaks the API contract), and saving it would read as a success.
  if (blob.size === 0) {
    throw new ApiError(response.status, "The server did not return an Excel file.");
  }
  return { blob, filename: filenameFrom(response.headers.get("content-disposition"), month) };
}
