import { redirect, type LoaderFunctionArgs } from "react-router";
import { isAuthError, requireConsoleRole } from "../adminLoader";
import { apiFetch } from "../../../services/api";
import { clearSession } from "../../../services/session";
import { fetchHistory, type HistoryPage } from "./employeeImportApi";

export type ImportOffice = { id: string; name: string };

export type EmployeeImportPageData =
  | { state: "ok"; offices: ImportOffice[]; token: string; history: HistoryPage }
  | { state: "failed" };

/**
 * The import page's loader (plan 8, P11). Owner only, others go home. The
 * office list feeds the Office select on the review table (Q-11).
 */
export async function employeeImportLoader({
  request,
}: LoaderFunctionArgs): Promise<EmployeeImportPageData> {
  try {
    const { token } = await requireConsoleRole(request, ["owner"]);
    const offices = await apiFetch<ImportOffice[]>("/api/v1/attendance/offices", {
      headers: { Authorization: `Bearer ${token}` },
      signal: request.signal,
    });
    // The first page of past imports (story 9 scope 4). "Load more" fetches the rest.
    const history = await fetchHistory(token, null, request.signal);
    return {
      state: "ok",
      offices: offices.map((o) => ({ id: o.id, name: o.name })),
      token,
      history,
    };
  } catch (error) {
    if (error instanceof Response) throw error;
    if (isAuthError(error)) {
      clearSession();
      throw redirect("/login");
    }
    if (request.signal.aborted) throw error;
    return { state: "failed" };
  }
}
