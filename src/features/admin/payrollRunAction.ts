import { redirect, type ActionFunctionArgs } from "react-router";
import { requireConsoleRole } from "./adminLoader";
import { withPayrollError } from "./payrollAction";
import { normalizeMoney } from "./payrollFormat";
import {
  approveRun,
  clearRunOverride,
  lockMonth,
  saveRunOverride,
  triggerRun,
} from "./payrollRunApi";
import { watchPayrollRun } from "./payrollRunWatcher";

/**
 * The runs/lock/override intents of the payroll page's action. The page's
 * one route action (payrollAction.ts) delegates here for these intents;
 * the same withPayrollError contract applies — BE 4xx copy verbatim.
 * Off-cycle staging writes live on the BE but need the membership row id
 * no shipped members surface carries, so they have no intents yet.
 */

export type PayrollRunActionResult =
  | { kind: "run-trigger"; state: "done" }
  | { kind: "run-trigger"; state: "error"; message: string }
  | { kind: "approve-run"; state: "done" }
  | { kind: "approve-run"; state: "error"; message: string }
  | { kind: "lock-month"; state: "done" }
  | { kind: "lock-month"; state: "error"; message: string }
  | { kind: "override-set"; state: "done" }
  | { kind: "override-set"; state: "error"; message: string }
  | { kind: "override-clear"; state: "done" }
  | { kind: "override-clear"; state: "error"; message: string }
  | { kind: "override-clear-all"; state: "done" }
  | { kind: "override-clear-all"; state: "error"; message: string };

const RUN_INTENTS = new Set([
  "run-trigger",
  "approve-run",
  "lock-month",
  "override-set",
  "override-clear",
  "override-clear-all",
]);

/** True when the form's intent belongs to this module — the page action
 *  asks before falling through to the config intents. */
export function isRunIntent(intent: string): boolean {
  return RUN_INTENTS.has(intent);
}

/** The rows behind "Reset all", parsed from the dialog's payload: unknown
 *  entries are dropped, never guessed at. */
function clearAllRows(raw: string): Array<{
  userId: string;
  field: "pf_employee" | "esi_employee" | "tds";
}> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  const rows: Array<{ userId: string; field: "pf_employee" | "esi_employee" | "tds" }> = [];
  for (const entry of parsed) {
    if (entry === null || typeof entry !== "object") continue;
    const { userId, field } = entry as { userId?: unknown; field?: unknown };
    if (typeof userId !== "string" || userId === "") continue;
    if (field !== "pf_employee" && field !== "esi_employee" && field !== "tds") continue;
    rows.push({ userId, field });
  }
  return rows;
}

const text = (form: FormData, key: string): string => {
  const value = form.get(key);
  return typeof value === "string" ? value.trim() : "";
};

const MONTH_SHAPE = /^\d{4}-(?:0[1-9]|1[0-2])$/;
const BAD_SEND = "That save could not be sent. Try again.";

function errorResult(intent: string, message: string): PayrollRunActionResult {
  if (intent === "approve-run") return { kind: "approve-run", state: "error", message };
  if (intent === "lock-month") return { kind: "lock-month", state: "error", message };
  if (intent === "override-set") return { kind: "override-set", state: "error", message };
  if (intent === "override-clear") return { kind: "override-clear", state: "error", message };
  if (intent === "override-clear-all")
    return { kind: "override-clear-all", state: "error", message };
  return { kind: "run-trigger", state: "error", message };
}

/** The form arrives already parsed — the page action reads the body once
 *  (a Request's form body is single-use) and hands it down with the intent. */
export async function adminPayrollRunAction(
  { request }: ActionFunctionArgs,
  form: FormData,
): Promise<PayrollRunActionResult | Response> {
  const intent = text(form, "intent");
  try {
    const { token } = await requireConsoleRole(request, ["owner"]);
    switch (intent) {
      case "run-trigger": {
        const month = text(form, "month");
        if (!MONTH_SHAPE.test(month))
          return errorResult(intent, "Pick a real month to run payroll for.");
        const run = await triggerRun(token, month, request.signal);
        // The run is async on the BE (the answer is the queued run) — the
        // watcher polls the runs list and toasts the outcome wherever the
        // person is, revalidating the page when it is mounted (CAP-9).
        watchPayrollRun(run);
        return { kind: "run-trigger", state: "done" };
      }
      case "approve-run": {
        const runId = text(form, "runId");
        if (runId === "") return errorResult(intent, BAD_SEND);
        await approveRun(token, runId, request.signal);
        // The loader revalidates after the action: the strip then reads the
        // BE's own approval state.
        return { kind: "approve-run", state: "done" };
      }
      case "lock-month": {
        const month = text(form, "month");
        if (!MONTH_SHAPE.test(month)) return errorResult(intent, BAD_SEND);
        await lockMonth(token, month, request.signal);
        // Land on the locked month itself: once it locks, the salary month
        // becomes the next one, so without this the owner would see an empty
        // next month and never the receipt (28-5 D15).
        return redirect(`/admin/company/payroll?tab=runs&month=${encodeURIComponent(month)}`);
      }
      case "override-set": {
        const userId = text(form, "userId");
        const month = text(form, "month");
        const rawField = text(form, "field");
        if (rawField !== "pf_employee" && rawField !== "esi_employee" && rawField !== "tds") {
          return errorResult(intent, BAD_SEND);
        }
        const field = rawField;
        const amount = normalizeMoney(text(form, "amount"));
        const acknowledged = form.get("acknowledgedLiability") === "true";
        if (userId === "" || !MONTH_SHAPE.test(month) || amount === null)
          return errorResult(
            intent,
            "Pick an employee, a month and an amount to set the override.",
          );
        await saveRunOverride(
          token,
          userId,
          { month, field, amount, acknowledgedLiability: acknowledged },
          request.signal,
        );
        return { kind: "override-set", state: "done" };
      }
      case "override-clear-all": {
        const month = text(form, "month");
        if (!MONTH_SHAPE.test(month)) return errorResult(intent, BAD_SEND);
        // The dialog sends the list it is showing; every row is re-checked
        // here so the wire only carries real months, ids and fields.
        const rows = clearAllRows(text(form, "rows"));
        if (rows.length === 0) {
          return errorResult(intent, "There is nothing to reset for this month any more.");
        }
        for (const row of rows) {
          await clearRunOverride(token, row.userId, month, row.field, request.signal);
        }
        return { kind: "override-clear-all", state: "done" };
      }
      case "override-clear": {
        const userId = text(form, "userId");
        const month = text(form, "month");
        const rawField = text(form, "field");
        if (rawField !== "pf_employee" && rawField !== "esi_employee" && rawField !== "tds") {
          return errorResult(intent, BAD_SEND);
        }
        if (userId === "" || !MONTH_SHAPE.test(month)) {
          return errorResult(intent, BAD_SEND);
        }
        await clearRunOverride(token, userId, month, rawField, request.signal);
        return { kind: "override-clear", state: "done" };
      }
      default:
        return errorResult(intent, BAD_SEND);
    }
  } catch (error) {
    return withPayrollError(error, request.signal, (message) => errorResult(intent, message));
  }
}
