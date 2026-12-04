import type { ActionFunctionArgs } from "react-router";
import { ApiError } from "../../services/api";
import { requireConsoleRole } from "./adminLoader";
import { withPayrollError } from "./payrollAction";
import { fetchStructures } from "./payrollApi";
import { fmtMonthHead } from "./payrollFormat";
import {
  cancelExtra,
  cancelRepeatGroup,
  createExtra,
  fetchExtras,
  updateExtra,
  type ExtraUpdateBody,
  type OffCycleLineView,
} from "./extrasApi";
import { extrasErrorMessage } from "./extrasErrors";
import {
  fmtSigned,
  monthsFrom,
  parseSignedMoney,
  structureMonthlyTotal,
  toPaise,
} from "./extrasMath";

/**
 * The extra-payment intents of the payroll page's action (28-13, 28-14).
 * The page's route action delegates here, like the run intents. The BE is
 * the guard for every money rule; this module only re-checks the shapes the
 * web sends, adds the advisory over-salary warning (FR10, decided web-side)
 * and turns a refusal into the dialog's sentence.
 */

export type ExtrasIntent = "extra-add" | "extra-edit" | "extra-cancel" | "extra-cancel-group";

export interface ExtrasActionResult {
  kind: ExtrasIntent;
  state: "done" | "error" | "confirm";
  message: string;
  /** The BE's error code, when the refusal had one. */
  code?: string;
  /** A duplicate's clashing Staged line — the dialog offers to open it. */
  existingLineId?: string;
}

const INTENTS = new Set<string>(["extra-add", "extra-edit", "extra-cancel", "extra-cancel-group"]);

export function isExtrasIntent(intent: string): intent is ExtrasIntent {
  return INTENTS.has(intent);
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MONTH_SHAPE = /^\d{4}-(?:0[1-9]|1[0-2])$/;
const BAD_SEND = "That save could not be sent. Try again.";

const text = (form: FormData, key: string): string => {
  const value = form.get(key);
  return typeof value === "string" ? value.trim() : "";
};

const result = (
  kind: ExtrasIntent,
  state: ExtrasActionResult["state"],
  message: string,
  extra: Partial<ExtrasActionResult> = {},
): ExtrasActionResult => ({ kind, state, message, ...extra });

export async function adminExtrasAction(
  { request }: ActionFunctionArgs,
  form: FormData,
  intent: ExtrasIntent,
): Promise<ExtrasActionResult> {
  try {
    const { token } = await requireConsoleRole(request, ["owner"]);
    const signal = request.signal;
    const name = text(form, "employeeName") || "This employee";
    const label = text(form, "label");
    switch (intent) {
      case "extra-cancel":
      case "extra-cancel-group": {
        const id = text(form, intent === "extra-cancel" ? "lineId" : "groupId");
        if (!UUID.test(id)) return result(intent, "error", BAD_SEND);
        try {
          if (intent === "extra-cancel") await cancelExtra(token, id, signal);
          else await cancelRepeatGroup(token, id, signal);
        } catch (error) {
          // A retried cancel that already landed answers 404: it is done.
          if (!(error instanceof ApiError && error.status === 404)) throw error;
        }
        return result(
          intent,
          "done",
          intent === "extra-cancel"
            ? `Cancelled ${label} for ${name}.`
            : `Cancelled the remaining months of ${label} for ${name}.`,
        );
      }
      case "extra-add":
      case "extra-edit": {
        const membershipId = text(form, "membershipId");
        const month = text(form, "month");
        const amount = parseSignedMoney(text(form, "amount"));
        const lineId = text(form, "lineId");
        if (!UUID.test(membershipId) || !MONTH_SHAPE.test(month)) {
          return result(intent, "error", "Choose an employee to save this extra payment.");
        }
        if (label === "" || label.length > 80) return result(intent, "error", "Enter a reason.");
        if (amount === null) {
          return result(intent, "error", "Enter an amount, like 5000 or -500. It cannot be zero.");
        }
        if (intent === "extra-edit" && !UUID.test(lineId)) return result(intent, "error", BAD_SEND);
        const repeatRaw = text(form, "repeatMonths");
        const repeat = intent === "extra-add" && repeatRaw !== "" ? Number(repeatRaw) : undefined;
        if (repeat !== undefined && (!Number.isInteger(repeat) || repeat < 2 || repeat > 12)) {
          return result(intent, "error", "Choose 2 to 12 months.");
        }
        const acknowledged = form.get("acknowledged") === "true";
        const tag = amount > 0 && form.get("wage") === "true" ? "wage" : "bonus";
        if (amount > 0 && form.get("confirmOver") !== "true") {
          const warning = await overSalaryWarning(
            token,
            form,
            month,
            membershipId,
            lineId,
            amount,
            signal,
          );
          if (warning !== null) return result(intent, "confirm", warning);
        }
        try {
          if (intent === "extra-add") {
            const key = text(form, "idempotencyKey");
            if (!UUID.test(key)) return result(intent, "error", BAD_SEND);
            await createExtra(
              token,
              {
                membershipId,
                month,
                label,
                amount,
                tag,
                acknowledged,
                ...(repeat ? { repeatMonths: repeat } : {}),
              },
              key,
              signal,
            );
            if (repeat !== undefined) {
              const months = monthsFrom(month, repeat);
              return result(
                intent,
                "done",
                `Saved ${repeat} months, ${fmtMonthHead(months[0])} to ${fmtMonthHead(months[repeat - 1])}.`,
              );
            }
            return result(
              intent,
              "done",
              `Saved. ${name}'s ${label} is staged for ${fmtMonthHead(month)}.`,
            );
          }
          const body: ExtraUpdateBody = { label, amount, tag };
          if (text(form, "originalMembershipId") !== membershipId) body.membershipId = membershipId;
          if (amount < 0) body.acknowledged = acknowledged;
          await updateExtra(token, lineId, body, signal);
          return result(intent, "done", "Saved.");
        } catch (error) {
          if (
            error instanceof ApiError &&
            error.errorCode === "DUPLICATE_RESOURCE" &&
            repeat === undefined
          ) {
            const existing = await clashingLine(token, month, membershipId, label, lineId, signal);
            return result(intent, "error", extrasErrorMessage(error), {
              code: error.errorCode,
              ...(existing?.status === "staged" ? { existingLineId: existing.id } : {}),
            });
          }
          throw error;
        }
      }
    }
  } catch (error) {
    return withPayrollError(error, request.signal, () =>
      result(intent, "error", extrasErrorMessage(error), {
        ...(error instanceof ApiError && error.errorCode !== undefined
          ? { code: error.errorCode }
          : {}),
      }),
    );
  }
}

/** FR10: extras that, with this one, come to more than the monthly salary
 *  ask before saving. Advisory only — any read that fails skips it. For a
 *  repeat, the first month stands for all. */
async function overSalaryWarning(
  token: string,
  form: FormData,
  month: string,
  membershipId: string,
  lineId: string,
  amount: number,
  signal: AbortSignal,
): Promise<string | null> {
  const userId = text(form, "employeeUserId");
  if (!UUID.test(userId)) return null;
  try {
    const [structures, lines] = await Promise.all([
      fetchStructures(token, userId, signal),
      fetchExtras(token, month, membershipId, signal),
    ]);
    const salary = structureMonthlyTotal(structures, month);
    if (salary === null || salary <= 0) return null;
    const others = lines
      .filter((line) => line.id !== lineId && line.amount > 0)
      .reduce((sum, line) => sum + toPaise(line.amount), 0);
    const extras = others + toPaise(amount);
    if (extras <= toPaise(salary)) return null;
    const name = text(form, "employeeName") || "this employee";
    return `Extras this month (${fmtSigned(extras / 100)}) are more than ${name}'s monthly salary (${fmtSigned(salary)}). Save anyway?`;
  } catch (error) {
    if (signal.aborted) throw error;
    return null;
  }
}

/** The line a duplicate refusal clashed with: same employee, same reason
 *  (case-insensitive, trimmed), not the line being edited. */
async function clashingLine(
  token: string,
  month: string,
  membershipId: string,
  label: string,
  lineId: string,
  signal: AbortSignal,
): Promise<OffCycleLineView | null> {
  try {
    const lines = await fetchExtras(token, month, membershipId, signal);
    const wanted = label.trim().toLowerCase();
    return (
      lines.find((line) => line.id !== lineId && line.label.trim().toLowerCase() === wanted) ?? null
    );
  } catch {
    return null;
  }
}
