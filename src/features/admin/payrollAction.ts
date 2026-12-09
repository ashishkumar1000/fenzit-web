import { redirect, type ActionFunctionArgs } from "react-router";
import { adminPayrollRunAction, isRunIntent } from "./payrollRunAction";
import { adminExtrasAction, isExtrasIntent, type ExtrasActionResult } from "./extrasAction";
import { ApiError } from "../../services/api";
import { clearSession } from "../../services/session";
import { messageForError, refusalMessage } from "../../utils/errorMessages";
import { pushToast } from "../../components/ui/toastStore";
import { isAuthError, requireConsoleRole } from "./adminLoader";
import { normalizeMoney } from "./payrollFormat";
import {
  createComponent,
  deactivateHead,
  deleteHead,
  resumeHead,
  saveEsiConfig,
  saveEsiExclusion,
  saveHead,
  savePfConfig,
  savePfExclusion,
  saveSettings,
  saveStructure,
  updateComponent,
  updateHead,
  type StructureLineInput,
} from "./payrollApi";
import { esiDraftErrors, esiDraftToBody } from "./esiForm";
import type { EsiDraft } from "./esiForm";
import type { FormulaNode } from "./payrollViews";

/**
 * The payroll page's action: one POST endpoint keyed by `intent`, mirroring
 * the employees page's action. Each intent parses the form into the exact
 * wire body, calls one API wrapper, and reports a `kind`-tagged result the
 * panel that submitted it renders inline (saved mark / plain-English error).
 */

export type PayrollActionResult =
  | { kind: "component-create"; state: "done" }
  | { kind: "component-create"; state: "error"; message: string }
  | { kind: "component-update"; state: "done"; componentId: string }
  | { kind: "component-update"; state: "error"; componentId: string; message: string }
  | { kind: "structure-save"; state: "done" }
  | { kind: "structure-save"; state: "error"; message: string }
  | { kind: "head-save"; state: "done" }
  | { kind: "head-save"; state: "error"; message: string }
  | { kind: "head-update"; state: "done" }
  | { kind: "head-update"; state: "error"; message: string }
  | { kind: "head-resume"; state: "done" }
  | { kind: "head-resume"; state: "error"; message: string }
  | { kind: "head-delete"; state: "done" }
  | { kind: "head-delete"; state: "error"; message: string }
  | { kind: "head-deactivate"; state: "done" }
  | { kind: "head-deactivate"; state: "error"; message: string }
  | { kind: "pf-config-save"; state: "done" }
  | { kind: "pf-config-save"; state: "error"; message: string }
  | { kind: "pf-exclusion-save"; state: "done" }
  | { kind: "pf-exclusion-save"; state: "error"; message: string }
  | { kind: "pf-exclusions-save"; state: "done" }
  | { kind: "pf-exclusions-save"; state: "error"; message: string }
  | { kind: "esi-config-save"; state: "done" }
  | { kind: "esi-config-save"; state: "error"; message: string }
  | { kind: "esi-exclusions-save"; state: "done" }
  | { kind: "esi-exclusions-save"; state: "error"; message: string }
  | { kind: "divisor-save"; state: "done" }
  | { kind: "divisor-save"; state: "error"; message: string };

const BAD_SEND = "That save could not be sent. Try again.";

/** A 403 that carries a payroll product code is a refusal, not a dead
 *  session (28-5, D9): the BE names who can lock, and the person must stay
 *  signed in to read it. Every other 403 stays with the session-loss rule. */
function isPayrollRefusal(error: unknown): error is ApiError & { errorCode: "PAYROLL_OWNER_ONLY" } {
  return (
    error instanceof ApiError && error.status === 403 && error.errorCode === "PAYROLL_OWNER_ONLY"
  );
}

/** The refusal's own sentence, else the shared copy for the code. */
function payrollRefusalMessage(error: ApiError): string {
  const body = error.body as { message?: unknown } | undefined;
  if (body !== undefined && typeof body.message === "string" && body.message !== "") {
    return body.message;
  }
  return messageForError(error);
}

/**
 * The payroll surfaces' error copy: the BE writes these refusals as product
 * copy (the February reason, the CoW window, the cycle chain, the
 * referencing-employees list) and journey-pins them, so a 4xx body's message
 * is shown verbatim. `ApiError.message` is only ever the generic status line
 * — the sentence lives in `error.body.message`. The one 403 whose body is
 * product copy (the owner-only lock) rides the same path; every other 403
 * stays with the shared mapping (the guard's message is developer copy);
 * everything else falls back to `messageForError` as everywhere else in the
 * console.
 */
export function beActionError(error: unknown): string {
  if (!(error instanceof ApiError)) return messageForError(error);
  if (isPayrollRefusal(error)) return payrollRefusalMessage(error);
  const refusal = refusalMessage(error);
  if (refusal !== null) return refusal;
  if (error.status >= 400 && error.status < 500 && error.status !== 403) {
    const body = error.body as { message?: unknown } | undefined;
    if (body !== undefined && typeof body.message === "string" && body.message !== "") {
      return body.message;
    }
  }
  return messageForError(error);
}

/** The shared catch shape (the employees action's withActionError, pointing
 *  at the payroll copy): session loss redirects, aborts stay quiet, anything
 *  else becomes the caller's error result. A payroll refusal 403 is told to
 *  the person, never treated as a lost session. */
export function withPayrollError<R>(
  error: unknown,
  signal: AbortSignal,
  build: (message: string) => R,
): R {
  if (error instanceof Response) throw error;
  if (isPayrollRefusal(error)) return build(payrollRefusalMessage(error));
  const refusal = refusalMessage(error);
  if (refusal !== null) return build(refusal);
  if (isAuthError(error)) {
    clearSession();
    throw redirect("/login");
  }
  if (signal.aborted) throw error;
  if (error instanceof DOMException && error.name === "AbortError") throw error;
  return build(beActionError(error));
}

const text = (form: FormData, key: string): string => {
  const value = form.get(key);
  return typeof value === "string" ? value.trim() : "";
};

const flag = (form: FormData, key: string): boolean | null => {
  const value = form.get(key);
  if (value === "true") return true;
  if (value === "false") return false;
  return null;
};

const DATE_SHAPE = /^\d{4}-\d{2}-\d{2}$/;

export async function adminPayrollAction(
  args: ActionFunctionArgs,
): Promise<
  PayrollActionResult | ExtrasActionResult | Awaited<ReturnType<typeof adminPayrollRunAction>>
> {
  const { request } = args;
  const form = await request.formData();
  const intent = text(form, "intent");
  // The runs/lock/override intents live in their own module — same route
  // action, one dispatch. The parsed form rides along: a Request's form
  // body is single-use, so the run action must not read it again.
  if (isRunIntent(intent)) return adminPayrollRunAction(args, form);
  if (isExtrasIntent(intent)) return adminExtrasAction(args, form, intent);
  try {
    const { token } = await requireConsoleRole(request, ["owner"]);
    switch (intent) {
      case "component-create": {
        const name = text(form, "name");
        if (name === "") return errorResult("component-create", "Name the component to save it.");
        const isBasic = flag(form, "isBasic");
        await createComponent(
          token,
          { name, ...(isBasic === true ? { isBasic: true } : {}) },
          request.signal,
        );
        return { kind: "component-create", state: "done" };
      }
      case "component-update": {
        const componentId = text(form, "componentId");
        if (componentId === "") return errorResult("component-update", BAD_SEND, componentId);
        const body: { name?: string; isBasic?: boolean; active?: boolean } = {};
        const name = text(form, "name");
        if (form.has("name") && name !== "") body.name = name;
        const isBasic = flag(form, "isBasic");
        if (isBasic !== null) body.isBasic = isBasic;
        const active = flag(form, "active");
        if (active !== null) body.active = active;
        if (Object.keys(body).length === 0)
          return errorResult("component-update", BAD_SEND, componentId);
        await updateComponent(token, componentId, body, request.signal);
        return { kind: "component-update", state: "done", componentId };
      }
      case "structure-save": {
        const userId = text(form, "userId");
        const effectiveFrom = text(form, "effectiveFrom");
        if (userId === "" || !DATE_SHAPE.test(effectiveFrom))
          return errorResult("structure-save", "Pick a real date and an employee to save.");
        const lines = parseLinesJson(text(form, "lines"));
        if (lines === null)
          return errorResult("structure-save", "That structure could not be sent. Try again.");
        await saveStructure(token, userId, { effectiveFrom, lines }, request.signal);
        return { kind: "structure-save", state: "done" };
      }
      case "head-save": {
        const name = text(form, "name");
        const kind = text(form, "kind") === "percent" ? "percent" : "flat";
        const amount = normalizeMoney(text(form, "amount"));
        const basis = text(form, "basis");
        const effectiveFrom = text(form, "effectiveFrom");
        if (name === "" || amount === null || !DATE_SHAPE.test(effectiveFrom))
          return errorResult(
            "head-save",
            "Enter a name, an amount and a real date to save the deduction.",
          );
        if (kind === "percent" && basis !== "basic" && basis !== "gross")
          return errorResult(
            "head-save",
            "A percentage deduction comes off Basic salary or Gross pay.",
          );
        await saveHead(
          token,
          {
            name,
            kind,
            amount,
            effectiveFrom,
            ...(kind === "percent" ? { basis: basis as "basic" | "gross" } : {}),
          },
          request.signal,
        );
        return { kind: "head-save", state: "done" };
      }
      case "head-update": {
        const headId = text(form, "headId");
        const kind = text(form, "kind") === "percent" ? "percent" : "flat";
        const amount = normalizeMoney(text(form, "amount"));
        const basis = text(form, "basis");
        if (headId === "" || amount === null)
          return errorResult("head-update", "Enter an amount to save the deduction.");
        if (kind === "percent" && basis !== "basic" && basis !== "gross")
          return errorResult(
            "head-update",
            "A percentage deduction comes off Basic salary or Gross pay.",
          );
        await updateHead(
          token,
          headId,
          {
            kind,
            amount,
            ...(kind === "percent" ? { basis: basis as "basic" | "gross" } : {}),
          },
          request.signal,
        );
        return { kind: "head-update", state: "done" };
      }
      case "head-resume": {
        const headId = text(form, "headId");
        if (headId === "") return errorResult("head-resume", BAD_SEND);
        await resumeHead(token, headId, request.signal);
        return { kind: "head-resume", state: "done" };
      }
      case "head-delete": {
        const headId = text(form, "headId");
        if (headId === "") return errorResult("head-delete", BAD_SEND);
        // The dialog's checkbox is the console's guard; keep it real here too.
        if (flag(form, "confirm") !== true)
          return errorResult("head-delete", "Tick the box to delete the deduction.");
        await deleteHead(token, headId, request.signal);
        return { kind: "head-delete", state: "done" };
      }
      case "head-deactivate": {
        const headId = text(form, "headId");
        if (headId === "") return errorResult("head-deactivate", BAD_SEND);
        if (flag(form, "confirm") !== true)
          return errorResult("head-deactivate", "Tick the box to stop the deduction.");
        await deactivateHead(token, headId, request.signal);
        return { kind: "head-deactivate", state: "done" };
      }
      case "pf-config-save": {
        const effectiveFrom = text(form, "effectiveFrom");
        const covered = flag(form, "covered");
        if (!DATE_SHAPE.test(effectiveFrom) || covered === null)
          return errorResult("pf-config-save", BAD_SEND);
        await savePfConfig(token, { effectiveFrom, covered }, request.signal);
        return { kind: "pf-config-save", state: "done" };
      }
      case "pf-exclusion-save": {
        const userId = text(form, "userId");
        const excluded = flag(form, "excluded");
        if (userId === "" || excluded === null) return errorResult("pf-exclusion-save", BAD_SEND);
        await savePfExclusion(token, userId, excluded, request.signal);
        return { kind: "pf-exclusion-save", state: "done" };
      }
      case "pf-exclusions-save": {
        const changes = form.getAll("change").flatMap((raw) => {
          const [userId, value] = String(raw).split(":");
          const excluded = value === "true" ? true : value === "false" ? false : null;
          return userId !== "" && userId !== undefined && excluded !== null
            ? [{ userId, excluded }]
            : [];
        });
        if (changes.length === 0) return errorResult("pf-exclusions-save", BAD_SEND);
        // The roster save is a set of per-employee writes; the first refusal
        // stops it and names the reason, so the owner can fix that person.
        for (const change of changes) {
          await savePfExclusion(token, change.userId, change.excluded, request.signal);
        }
        // The modal closes on success, so the confirmation lives in the toast
        // layer where it cannot scroll away with the card.
        pushToast("PF exclusions saved.", "success");
        return { kind: "pf-exclusions-save", state: "done" };
      }
      case "esi-config-save": {
        const covered = flag(form, "covered");
        const wageBase = text(form, "wageBase");
        const rounding = text(form, "rounding");
        if (
          covered === null ||
          (wageBase !== "gross" && wageBase !== "basic") ||
          (rounding !== "up" && rounding !== "nearest" && rounding !== "none")
        ) {
          return errorResult("esi-config-save", BAD_SEND);
        }
        const draft: EsiDraft = {
          effectiveFrom: text(form, "effectiveFrom"),
          employeeRate: text(form, "employeeRate"),
          employerRate: text(form, "employerRate"),
          wageCeiling: text(form, "wageCeiling"),
          dailyWageExemption: text(form, "dailyWageExemption"),
          wageBase,
          rounding,
        };
        const body = esiDraftToBody(draft, covered);
        if (body === null) {
          const first = Object.values(esiDraftErrors(draft))[0] ?? BAD_SEND;
          return errorResult("esi-config-save", first);
        }
        await saveEsiConfig(token, body, request.signal);
        pushToast("ESI settings saved.", "success");
        return { kind: "esi-config-save", state: "done" };
      }
      case "esi-exclusions-save": {
        const changes = form.getAll("change").flatMap((raw) => {
          const [userId, value] = String(raw).split(":");
          const excluded = value === "true" ? true : value === "false" ? false : null;
          return userId !== "" && userId !== undefined && excluded !== null
            ? [{ userId, excluded }]
            : [];
        });
        if (changes.length === 0) return errorResult("esi-exclusions-save", BAD_SEND);
        // Same refusal rule as PF: the first refusal stops the roster save and
        // names that employee, so the owner can fix the person and retry.
        for (const change of changes) {
          await saveEsiExclusion(token, change.userId, change.excluded, request.signal);
        }
        pushToast("ESI exclusions saved.", "success");
        return { kind: "esi-exclusions-save", state: "done" };
      }
      case "divisor-save": {
        const divisor = text(form, "divisorConvention");
        if (divisor !== "calendar" && divisor !== "fixed-30" && divisor !== "fixed-26")
          return errorResult("divisor-save", "Pick one of the three options.");
        await saveSettings(token, divisor, request.signal);
        return { kind: "divisor-save", state: "done" };
      }
      default:
        return errorResult("divisor-save", BAD_SEND);
    }
  } catch (error) {
    // The component dialog matches its own error by the row's id, so the id
    // rides even through a thrown fetch — the other dialogs each own their
    // kind outright.
    const componentId = text(form, "componentId");
    return withPayrollError(error, request.signal, (message) =>
      errorResult(intent, message, componentId),
    );
  }
}

function errorResult(intent: string, message: string, componentId?: string): PayrollActionResult {
  if (intent === "component-update") {
    return {
      kind: "component-update",
      state: "error",
      componentId: componentId ?? "",
      message,
    };
  }
  switch (intent) {
    case "component-create":
      return { kind: "component-create", state: "error", message };
    case "structure-save":
      return { kind: "structure-save", state: "error", message };
    case "head-save":
      return { kind: "head-save", state: "error", message };
    case "head-update":
      return { kind: "head-update", state: "error", message };
    case "head-resume":
      return { kind: "head-resume", state: "error", message };
    case "head-delete":
      return { kind: "head-delete", state: "error", message };
    case "head-deactivate":
      return { kind: "head-deactivate", state: "error", message };
    case "pf-config-save":
      return { kind: "pf-config-save", state: "error", message };
    case "pf-exclusion-save":
      return { kind: "pf-exclusion-save", state: "error", message };
    case "pf-exclusions-save":
      return { kind: "pf-exclusions-save", state: "error", message };
    case "esi-config-save":
      return { kind: "esi-config-save", state: "error", message };
    case "esi-exclusions-save":
      return { kind: "esi-exclusions-save", state: "error", message };
    default:
      return { kind: "divisor-save", state: "error", message };
  }
}

/** The editor hands the exact lines array over as JSON; this restores it and
 *  checks the wire shape only (one line per component, amount XOR formula,
 *  formula nodes built by the editor). Domain refusals stay with the BE. */
function parseLinesJson(raw: string): StructureLineInput[] | null {
  if (raw === "") return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!Array.isArray(parsed) || parsed.length === 0 || parsed.length > 100) return null;
  const seen = new Set<string>();
  const lines: StructureLineInput[] = [];
  for (const entry of parsed) {
    if (typeof entry !== "object" || entry === null) return null;
    const line = entry as { componentId?: unknown; amount?: unknown; formula?: unknown };
    if (typeof line.componentId !== "string" || line.componentId === "") return null;
    if (seen.has(line.componentId)) return null;
    seen.add(line.componentId);
    if (typeof line.amount === "string" && line.formula === undefined) {
      const amount = normalizeMoney(line.amount);
      if (amount === null) return null;
      lines.push({ componentId: line.componentId, amount });
      continue;
    }
    if (line.amount === undefined && isFormulaNode(line.formula)) {
      lines.push({ componentId: line.componentId, formula: line.formula });
      continue;
    }
    return null;
  }
  return lines;
}

function isFormulaNode(value: unknown): value is FormulaNode {
  if (typeof value !== "object" || value === null) return false;
  const node = value as {
    kind?: unknown;
    percent?: unknown;
    value?: unknown;
    of?: unknown;
    op?: unknown;
    left?: unknown;
    right?: unknown;
    componentId?: unknown;
  };
  switch (node.kind) {
    case "component":
      return typeof node.componentId === "string" && node.componentId !== "";
    case "const":
      return typeof node.value === "number" && Number.isFinite(node.value);
    case "percent-of":
      return (
        typeof node.percent === "number" && Number.isFinite(node.percent) && isFormulaNode(node.of)
      );
    case "binary":
      return (
        (node.op === "+" || node.op === "-" || node.op === "*" || node.op === "/") &&
        isFormulaNode(node.left) &&
        isFormulaNode(node.right)
      );
    default:
      return false;
  }
}
