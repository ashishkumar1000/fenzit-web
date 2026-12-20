import { redirect, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import { ApiError } from "../../services/api";
import { clearSession } from "../../services/session";
import { messageForError } from "../../utils/errorMessages";
import { isAuthError, requireConsoleRole } from "./adminLoader";
import { istFirstOfMonth } from "./format";
import { fetchMembers, type MemberRow } from "./companyApi";
import { EMPLOYMENT_FIELDS } from "./employmentSections";
import { settle, type Slice } from "./slice";
import {
  fetchComponents,
  fetchCurrentMonthStatus,
  fetchEmployment,
  fetchEsiConfig,
  fetchEsiExclusions,
  fetchHeads,
  fetchPfConfig,
  fetchPfExclusions,
  fetchSalaryRevisions,
  fetchSettings,
  fetchStructures,
  saveEmployment,
  type EmploymentPatch,
} from "./payrollApi";
import type {
  DeductionHeadView,
  EmploymentView,
  PayrollEsiConfigListView,
  PayrollEsiExclusionsView,
  PayrollPfConfigView,
  PayrollPfExclusionsView,
  PayrollSettingsView,
  SalaryComponentView,
  SalaryRevisionReportView,
  SalaryStructureView,
} from "./payrollViews";
import { loadRunsTab, loadAuditTab, type PayrollRunTabData } from "./payrollRunLoaders";
import { fetchRunOverrides, type RunOverrideRowView } from "./payrollRunApi";
import type { PayrollOverrideLookup } from "./payrollOverrideResource";
import { loadExtrasTab, type ExtrasTabData } from "./extrasLoaders";

/**
 * Loaders for the payroll page and the employment resource route. The page
 * keeps the jobs-page idiom: the URL's `?tab=` picks the section and only
 * that section's data is fetched; every section settles on its own so one
 * failed fetch is a quiet line, never a blank page. The employment resource
 * route exists for the Employees page's dialog — a loader to open with and
 * an action to save through, no page of its own.
 */

export type PayrollTab =
  "components" | "structures" | "revisions" | "deductions" | "runs" | "extras" | "audit";

const TABS = new Set<PayrollTab>([
  "components",
  "structures",
  "revisions",
  "deductions",
  "runs",
  "extras",
  "audit",
]);

/** A real month key: "2026-12", never "2026-13" or a full date. */
const MONTH_SHAPE = /^\d{4}-(?:0[1-9]|1[0-2])$/;

/** The address's tab — the first tab when the address is bare (and when a
 *  removed tab, such as the old Salary Calendar, is still in an open link).
 *  The retired Government Rules tab now lives inside Deductions. */
export function readPayrollTab(url: URL): PayrollTab {
  const requested = url.searchParams.get("tab") ?? "";
  if (requested === "statutory") return "deductions";
  return TABS.has(requested as PayrollTab) ? (requested as PayrollTab) : "components";
}

/** Every `ok` answer carries the caller's real ownership (28-5): the heading
 *  pill and the lock card choose on it, never on a name or a console role. */
type Owned<T> = T & { isOwner: boolean };
type RunsTabOk = Extract<PayrollRunTabData, { state: "ok" }>;

export type PayrollData =
  | { state: "failed"; tab: PayrollTab }
  | Owned<RunsTabOk>
  | Owned<ExtrasTabData>
  | Owned<{
      state: "ok";
      tab: "components";
      components: Slice<SalaryComponentView[]>;
    }>
  | Owned<{
      state: "ok";
      tab: "structures";
      /** The team (active + invited) for the picker. */
      members: Slice<MemberRow[]>;
      /** The `?employee=` choice as a real member row, or null. */
      employee: MemberRow | null;
      /** The chosen employee's revisions; ok-false reads as "no structure yet". */
      structures: Slice<SalaryStructureView[]>;
      components: Slice<SalaryComponentView[]>;
      /** The company's one divisor setting, shown above the structures. */
      settings: Slice<PayrollSettingsView>;
    }>
  | Owned<{
      state: "ok";
      tab: "revisions";
      /** The month the report answers for (the BE's answer, never the browser clock). */
      month: string;
      /** The company's current salary month, for the "Back to" link. */
      salaryMonth: string;
      report: Slice<SalaryRevisionReportView>;
    }>
  | Owned<{
      state: "ok";
      tab: "deductions";
      /** The company's own (non-statutory) deduction heads. */
      heads: Slice<DeductionHeadView[]>;
      members: Slice<MemberRow[]>;
      pfRows: Slice<PayrollPfConfigView[]>;
      pfExclusions: Slice<PayrollPfExclusionsView>;
      /** The dated ESI revisions plus the government defaults. */
      esiConfig: Slice<PayrollEsiConfigListView>;
      /** Everyone excluded from ESI, for the card's count. */
      esiExclusions: Slice<PayrollEsiExclusionsView>;
      /** The month a one-off government-deduction change applies to. */
      salaryMonth: string;
      /** False when the salary-month status could not be read: statutory
       *  switch writes are blocked rather than dated off a calendar guess. */
      salaryMonthKnown: boolean;
      /** False when the month is locked or its status could not be read: a
       *  one-off change then has no month it could safely land on. */
      overrideAllowed: boolean;
      /** The month's existing overrides, for the dialog's review list. */
      overrides: Slice<RunOverrideRowView[]>;
    }>;

/**
 * The override dialog's selection check (`company/payroll/override`): the
 * stored amount for one employee, one month and one amount type. Answers
 * "none" as a normal result; a failed read is a state, not an error page,
 * because the dialog can still be used with the page's month list.
 */
export async function payrollOverrideLoader({
  request,
}: LoaderFunctionArgs): Promise<PayrollOverrideLookup> {
  const url = new URL(request.url);
  const month = url.searchParams.get("month") ?? "";
  const userId = url.searchParams.get("userId") ?? "";
  const field = url.searchParams.get("field") ?? "";
  if (
    !MONTH_SHAPE.test(month) ||
    userId === "" ||
    (field !== "pf_employee" && field !== "esi_employee" && field !== "tds")
  ) {
    return { state: "error" };
  }
  try {
    const { token } = await requireConsoleRole(request, ["owner"]);
    const list = await fetchRunOverrides(token, month, { userId, field }, request.signal);
    return { state: "ok", override: list.overrides[0] ?? null };
  } catch (error) {
    if (error instanceof Response) throw error;
    if (isAuthError(error)) {
      clearSession();
      throw redirect("/login");
    }
    return { state: "error" };
  }
}

export async function adminPayrollLoader({ request }: LoaderFunctionArgs): Promise<PayrollData> {
  const url = new URL(request.url);
  const tab = readPayrollTab(url);
  try {
    const { token, me } = await requireConsoleRole(request, ["owner"]);
    const isOwner = me.isOwner === true;
    // The run tabs' data lives in its own module — same loader, one dispatch.
    if (tab === "runs" || tab === "audit") {
      const data =
        tab === "runs"
          ? await loadRunsTab(request, token, tab)
          : await loadAuditTab(request, token, tab);
      return data.state === "ok" ? { ...data, isOwner } : data;
    }
    if (tab === "extras") {
      const data = await loadExtrasTab(request, token);
      return data.state === "ok" ? { ...data, isOwner } : data;
    }
    switch (tab) {
      case "components": {
        return {
          state: "ok",
          tab,
          isOwner,
          components: await settle(() => fetchComponents(token, request.signal)),
        };
      }
      case "structures": {
        const employeeId = url.searchParams.get("employee") ?? "";
        const [members, components, settings] = await Promise.all([
          settle(() => fetchMembers(token, request.signal)),
          settle(() => fetchComponents(token, request.signal)),
          settle(() => fetchSettings(token, request.signal)),
        ]);
        const employee =
          employeeId !== "" && members.ok
            ? (members.data.find((m) => m.userId === employeeId) ?? null)
            : null;
        // A hand-typed or stale employee id answers 404 from the BE — that
        // reads as "nobody chosen" (the picker re-renders), not as a failed
        // page; a genuinely dead fetch still shows the retry line.
        const structures = await structuresFor(token, employee, request.signal);
        return {
          state: "ok",
          tab,
          isOwner,
          members,
          employee,
          structures,
          components,
          settings,
        };
      }
      case "revisions": {
        const requested = url.searchParams.get("month") ?? "";
        const monthParam = MONTH_SHAPE.test(requested) ? requested : undefined;
        // The tab opens on the salary month the rest of the page is on, not
        // the calendar month: a company still paying November must not land
        // on December with a "Back to November" offered for a month it never
        // left.
        const current = await settle(() => fetchCurrentMonthStatus(token, request.signal));
        const asked = monthParam ?? (current.ok ? current.data.runnableMonth : undefined);
        const report = await settle(() => fetchSalaryRevisions(token, asked, request.signal));
        const month = report.ok ? report.data.month : (asked ?? istFirstOfMonth().slice(0, 7));
        return {
          state: "ok",
          tab,
          isOwner,
          month,
          salaryMonth: current.ok ? current.data.runnableMonth : month,
          report,
        };
      }
      case "deductions": {
        // One tab, two sections: the statutory cards and the company's own
        // heads settle independently, so either can fail with its own retry.
        const [heads, members, pfRows, pfExclusions, esiConfig, esiExclusions, current] =
          await Promise.all([
            settle(() => fetchHeads(token, request.signal)),
            settle(() => fetchMembers(token, request.signal)),
            settle(() => fetchPfConfig(token, request.signal)),
            settle(() => fetchPfExclusions(token, request.signal)),
            settle(() => fetchEsiConfig(token, request.signal)),
            settle(() => fetchEsiExclusions(token, request.signal)),
            settle(() => fetchCurrentMonthStatus(token, request.signal)),
          ]);
        const salaryMonth = current.ok ? current.data.runnableMonth : istFirstOfMonth().slice(0, 7);
        const overrides = current.ok
          ? await settle(() => fetchRunOverrides(token, salaryMonth, {}, request.signal))
          : ({ ok: false } as const);
        return {
          state: "ok",
          tab: "deductions",
          isOwner,
          /** The month a one-off government-deduction change applies to. */
          salaryMonth,
          salaryMonthKnown: current.ok,
          /** A locked month cannot re-run, and a month whose status failed to
           *  read is not a month to write to. */
          overrideAllowed: current.ok && !current.data.locked,
          overrides: overrides.ok ? { ok: true, data: overrides.data.overrides } : { ok: false },
          heads,
          members,
          pfRows,
          pfExclusions,
          esiConfig,
          esiExclusions,
        };
      }
      default:
        // The tab union is closed and readPayrollTab already filtered; an
        // unknown value must never silently render another section's data.
        return { state: "failed", tab };
    }
  } catch (error) {
    if (error instanceof Response) throw error;
    if (isAuthError(error)) {
      clearSession();
      throw redirect("/login");
    }
    if (request.signal.aborted) throw error;
    return { state: "failed", tab };
  }
}

async function structuresFor(
  token: string,
  employee: MemberRow | null,
  signal: AbortSignal,
): Promise<Slice<SalaryStructureView[]>> {
  if (employee === null) return { ok: true, data: [] };
  try {
    return { ok: true, data: await fetchStructures(token, employee.userId, signal) };
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return { ok: true, data: [] };
    return { ok: false };
  }
}

/** ── The employment resource route (the Employees page's dialog) ──────── */

export type EmploymentResource =
  { state: "ok"; employment: EmploymentView } | { state: "not-found" } | { state: "failed" };

/** The dialog's open read. The route carries PAN/DOB/bank for one member,
 *  so the role gate sits before the fetch and the answer never leaks past
 *  the owner. */
export async function payrollEmploymentLoader({
  request,
}: LoaderFunctionArgs): Promise<EmploymentResource> {
  try {
    const { token } = await requireConsoleRole(request, ["owner"]);
    // The id comes from a table row; a stale one answers 404 from the BE,
    // which the catch below maps to the dialog's "not on the team" state.
    const userId = new URL(request.url).searchParams.get("userId") ?? "";
    if (userId === "") return { state: "not-found" };
    const employment = await fetchEmployment(token, userId, request.signal);
    return { state: "ok", employment };
  } catch (error) {
    if (error instanceof Response) throw error;
    if (isAuthError(error)) {
      clearSession();
      throw redirect("/login");
    }
    if (request.signal.aborted) throw error;
    if (error instanceof ApiError && error.status === 404) return { state: "not-found" };
    return { state: "failed" };
  }
}

/** The dialog's save. The form carries one field per changed key (the
 *  dialog diffs against the loaded row); the action forwards exactly those
 *  keys — untouched fields never reach the wire, so nothing can be cleared
 *  by accident. An emptied touched field rides the form as `""` and leaves
 *  the action as JSON `null`: the BE's clear verb for every employment
 *  field (shaped fields refuse `""` outright — a date, PAN or IFSC cannot
 *  "be" an empty string — and plain-text fields clear identically through
 *  the BE's own normalisation). */
export type EmploymentSaveResult =
  | { state: "done"; employment: EmploymentView }
  | { state: "error"; message: string }
  | { state: "not-found" };

export async function payrollEmploymentAction({
  request,
}: ActionFunctionArgs): Promise<EmploymentSaveResult> {
  const form = await request.formData();
  const userId = typeof form.get("userId") === "string" ? (form.get("userId") as string) : "";
  if (userId === "") return { state: "not-found" };
  const body: EmploymentPatch = {};
  for (const field of EMPLOYMENT_FIELDS) {
    const value = form.get(field);
    if (typeof value === "string") {
      const trimmed = value.trim();
      if (field === "employeeCode") {
        // The code never clears — the dialog blocks it; forwarding "" would
        // only earn the BE's refusal, so keep it a string.
        body[field] = trimmed;
        continue;
      }
      // "" = clear (the BE's null verb — shaped fields refuse an empty
      // string outright); a value sets.
      body[field] = trimmed === "" ? null : trimmed;
    }
  }
  if (Object.keys(body).length === 0) {
    return { state: "error", message: "Nothing changed yet — edit a field to save." };
  }
  try {
    const { token } = await requireConsoleRole(request, ["owner"]);
    const employment = await saveEmployment(token, userId, body, request.signal);
    return { state: "done", employment };
  } catch (error) {
    if (error instanceof Response) throw error;
    if (isAuthError(error)) {
      clearSession();
      throw redirect("/login");
    }
    if (request.signal.aborted) throw error;
    if (error instanceof ApiError && error.status === 404) return { state: "not-found" };
    // The employment refusals are plain-English BE copy (the code clash,
    // the exit-before-join rule) — same verbatim-4xx contract as the page.
    if (
      error instanceof ApiError &&
      error.status >= 400 &&
      error.status < 500 &&
      error.status !== 403
    ) {
      const errBody = error.body as { message?: unknown } | undefined;
      if (errBody !== undefined && typeof errBody.message === "string" && errBody.message !== "") {
        return { state: "error", message: errBody.message };
      }
    }
    return { state: "error", message: messageForError(error) };
  }
}
