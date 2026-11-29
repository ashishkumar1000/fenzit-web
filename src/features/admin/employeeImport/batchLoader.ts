import { redirect, type LoaderFunctionArgs } from "react-router";
import { isAuthError, requireConsoleRole } from "../adminLoader";
import { clearSession } from "../../../services/session";
import { ApiError, apiFetch } from "../../../services/api";
import type { BatchStatusView } from "./employeeImportApi";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type BatchPageData =
  | { state: "ok"; token: string; batchId: string; initial: BatchStatusView }
  | { state: "not_found" }
  | { state: "failed" };

/**
 * The batch page's loader (story 9 P2, P3). Owner only. A malformed id is
 * checked before any request. A 404 means "not found", and the poll never starts.
 */
export async function batchLoader({ request, params }: LoaderFunctionArgs): Promise<BatchPageData> {
  const batchId = params.batchId ?? "";
  if (!UUID.test(batchId)) return { state: "not_found" };
  try {
    const { token } = await requireConsoleRole(request, ["owner"]);
    const initial = await apiFetch<BatchStatusView>(`/api/v1/members/import/batches/${batchId}`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: request.signal,
    });
    return { state: "ok", token, batchId, initial };
  } catch (error) {
    if (error instanceof Response) throw error;
    if (isAuthError(error)) {
      clearSession();
      throw redirect("/login");
    }
    if (request.signal.aborted) throw error;
    if (error instanceof ApiError && error.status === 404) return { state: "not_found" };
    return { state: "failed" };
  }
}
