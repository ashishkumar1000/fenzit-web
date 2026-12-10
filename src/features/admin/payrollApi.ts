import { apiFetch } from "../../services/api";
import type {
  DeductionHeadView,
  DivisorConvention,
  EmploymentView,
  FormulaNode,
  PayrollEsiConfigInput,
  PayrollEsiConfigListView,
  PayrollEsiConfigView,
  PayrollEsiExclusionView,
  PayrollEsiExclusionsView,
  PayrollMonthStatusView,
  PayrollPfConfigView,
  PayrollPfExclusionsView,
  PayrollPfExclusionView,
  PayrollSettingsView,
  SalaryComponentView,
  SalaryRevisionReportView,
  SalaryStructurePreviewView,
  SalaryStructureView,
  TdsConfigView,
} from "./payrollViews";

/**
 * Clients for the payroll configuration surfaces (epic 23, stories 1/3/4/5 —
 * all shipped, all granted to `payroll.config` / `member.employment`, i.e.
 * the company admin alone). Every wrapper is a thin typed fetch: the views
 * live in payrollViews.ts, the wire contracts live on the BE.
 */

/** ── Salary components (23-3) ─────────────────────────────────────────── */

export function fetchComponents(
  token: string,
  signal?: AbortSignal,
): Promise<SalaryComponentView[]> {
  return apiFetch<SalaryComponentView[]>("/api/v1/payroll/components", {
    headers: { Authorization: `Bearer ${token}` },
    signal,
  });
}

export function createComponent(
  token: string,
  body: { name: string; isBasic?: boolean },
  signal?: AbortSignal,
): Promise<SalaryComponentView> {
  return apiFetch<SalaryComponentView>("/api/v1/payroll/components", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
}

/** The edit is tri-state on the wire — a key the caller leaves out is left
 *  alone; `null` is refused by the BE (there is no clear verb), so the
 *  dialogs build the body from only the fields that changed. */
export function updateComponent(
  token: string,
  componentId: string,
  body: { name?: string; isBasic?: boolean; active?: boolean },
  signal?: AbortSignal,
): Promise<SalaryComponentView> {
  return apiFetch<SalaryComponentView>(
    `/api/v1/payroll/components/${encodeURIComponent(componentId)}`,
    {
      method: "PATCH",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal,
    },
  );
}

/** ── Salary structures (23-3) ─────────────────────────────────────────── */

export function fetchStructures(
  token: string,
  userId: string,
  signal?: AbortSignal,
): Promise<SalaryStructureView[]> {
  return apiFetch<SalaryStructureView[]>(
    `/api/v1/members/${encodeURIComponent(userId)}/salary-structures`,
    { headers: { Authorization: `Bearer ${token}` }, signal },
  );
}

/** One line of a structure save: an amount XOR a formula AST, keyed by the
 *  component's id. Money arrives as 2dp text; the AST numbers are JSON
 *  numbers (formula.ts validates them as finite). */
export interface StructureLineInput {
  componentId: string;
  amount?: string;
  formula?: FormulaNode;
}

export function saveStructure(
  token: string,
  userId: string,
  body: { effectiveFrom: string; lines: StructureLineInput[] },
  signal?: AbortSignal,
): Promise<SalaryStructureView> {
  return apiFetch<SalaryStructureView>(
    `/api/v1/members/${encodeURIComponent(userId)}/salary-structures`,
    {
      method: "PUT",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal,
    },
  );
}

/** What a draft's lines would pay, priced by the BE's own evaluator: the
 *  monthly gross and each line's computed amount. Nothing is written, and no
 *  effective date is involved — this is the editor's running figure, so the
 *  browser never works out a percentage itself. */
export function previewStructure(
  token: string,
  userId: string,
  lines: StructureLineInput[],
  signal?: AbortSignal,
): Promise<SalaryStructurePreviewView> {
  return apiFetch<SalaryStructurePreviewView>(
    `/api/v1/members/${encodeURIComponent(userId)}/salary-structures/preview`,
    {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ lines }),
      signal,
    },
  );
}

/** The company-wide revision report for one month (omit the month for the
 *  company's current one). */
export function fetchSalaryRevisions(
  token: string,
  month: string | undefined,
  signal?: AbortSignal,
): Promise<SalaryRevisionReportView> {
  const query = month === undefined ? "" : `?month=${encodeURIComponent(month)}`;
  return apiFetch<SalaryRevisionReportView>(`/api/v1/payroll/salary-revisions${query}`, {
    headers: { Authorization: `Bearer ${token}` },
    signal,
  });
}

/** ── Deduction heads (23-5) ───────────────────────────────────────────── */
export function fetchHeads(token: string, signal?: AbortSignal): Promise<DeductionHeadView[]> {
  return apiFetch<DeductionHeadView[]>("/api/v1/payroll/deduction-heads", {
    headers: { Authorization: `Bearer ${token}` },
    signal,
  });
}

/** Create-or-replace for the same name + effective date (the BE's POST
 *  semantics — there is no separate update verb). */
export function saveHead(
  token: string,
  body: {
    name: string;
    kind: "flat" | "percent";
    amount: string;
    basis?: "basic" | "gross";
    effectiveFrom: string;
  },
  signal?: AbortSignal,
): Promise<DeductionHeadView> {
  return apiFetch<DeductionHeadView>("/api/v1/payroll/deduction-heads", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
}

/** Retire one dated revision. The BE refuses without `confirm: true`; the
 *  row keeps its history and Resume puts it back. */
export function deactivateHead(
  token: string,
  headId: string,
  signal?: AbortSignal,
): Promise<DeductionHeadView> {
  return apiFetch<DeductionHeadView>(
    `/api/v1/payroll/deduction-heads/${encodeURIComponent(headId)}/deactivate`,
    {
      method: "PUT",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ confirm: true }),
      signal,
    },
  );
}

/** Edit one saved revision in place — its figure only. The name and the
 *  effective date identify the revision, so the BE does not accept them. */
export function updateHead(
  token: string,
  headId: string,
  body: {
    kind: "flat" | "percent";
    amount: string;
    basis?: "basic" | "gross";
  },
  signal?: AbortSignal,
): Promise<DeductionHeadView> {
  return apiFetch<DeductionHeadView>(
    `/api/v1/payroll/deduction-heads/${encodeURIComponent(headId)}`,
    {
      method: "PUT",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal,
    },
  );
}

/** Put a retired revision back into effect (idempotent for an active one). */
export function resumeHead(
  token: string,
  headId: string,
  signal?: AbortSignal,
): Promise<DeductionHeadView> {
  return apiFetch<DeductionHeadView>(
    `/api/v1/payroll/deduction-heads/${encodeURIComponent(headId)}/resume`,
    {
      method: "PUT",
      headers: { Authorization: `Bearer ${token}` },
      signal,
    },
  );
}

/** Delete one dated revision for good. The BE requires the explicit
 *  confirm — the dialog's checkbox is the console's half of that gate. */
export function deleteHead(
  token: string,
  headId: string,
  signal?: AbortSignal,
): Promise<DeductionHeadView> {
  return apiFetch<DeductionHeadView>(
    `/api/v1/payroll/deduction-heads/${encodeURIComponent(headId)}?confirm=true`,
    {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
      signal,
    },
  );
}

/** ── Statutory config (23-5) ──────────────────────────────────────────── */

export function fetchPfConfig(token: string, signal?: AbortSignal): Promise<PayrollPfConfigView[]> {
  return apiFetch<PayrollPfConfigView[]>("/api/v1/payroll/pf-config", {
    headers: { Authorization: `Bearer ${token}` },
    signal,
  });
}

export function savePfConfig(
  token: string,
  body: { effectiveFrom: string; covered: boolean },
  signal?: AbortSignal,
): Promise<PayrollPfConfigView> {
  return apiFetch<PayrollPfConfigView>("/api/v1/payroll/pf-config", {
    method: "PUT",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
}

/** Every PF exclusion on file, as membership ids. */
export function fetchPfExclusions(
  token: string,
  signal?: AbortSignal,
): Promise<PayrollPfExclusionsView> {
  return apiFetch<PayrollPfExclusionsView>("/api/v1/payroll/pf-exclusions", {
    headers: { Authorization: `Bearer ${token}` },
    signal,
  });
}

export function fetchPfExclusion(
  token: string,
  userId: string,
  signal?: AbortSignal,
): Promise<PayrollPfExclusionView> {
  return apiFetch<PayrollPfExclusionView>(
    `/api/v1/payroll/employees/${encodeURIComponent(userId)}/pf-exclusion`,
    { headers: { Authorization: `Bearer ${token}` }, signal },
  );
}

export function savePfExclusion(
  token: string,
  userId: string,
  excluded: boolean,
  signal?: AbortSignal,
): Promise<PayrollPfExclusionView> {
  return apiFetch<PayrollPfExclusionView>(
    `/api/v1/payroll/employees/${encodeURIComponent(userId)}/pf-exclusion`,
    {
      method: "PUT",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ excluded }),
      signal,
    },
  );
}

/** ── ESI config (configurable statutory) ──────────────────────────────── */

export function fetchEsiConfig(
  token: string,
  signal?: AbortSignal,
): Promise<PayrollEsiConfigListView> {
  return apiFetch<PayrollEsiConfigListView>("/api/v1/payroll/esi-config", {
    headers: { Authorization: `Bearer ${token}` },
    signal,
  });
}

/** One PUT writes the whole dated revision — the switch and every rule. */
export function saveEsiConfig(
  token: string,
  body: PayrollEsiConfigInput,
  signal?: AbortSignal,
): Promise<PayrollEsiConfigView> {
  return apiFetch<PayrollEsiConfigView>("/api/v1/payroll/esi-config", {
    method: "PUT",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
}

/** Every ESI exclusion on file, plus the roster split by ESI number. */
export function fetchEsiExclusions(
  token: string,
  signal?: AbortSignal,
): Promise<PayrollEsiExclusionsView> {
  return apiFetch<PayrollEsiExclusionsView>("/api/v1/payroll/esi-exclusions", {
    headers: { Authorization: `Bearer ${token}` },
    signal,
  });
}

export function saveEsiExclusion(
  token: string,
  userId: string,
  excluded: boolean,
  signal?: AbortSignal,
): Promise<PayrollEsiExclusionView> {
  return apiFetch<PayrollEsiExclusionView>(
    `/api/v1/payroll/employees/${encodeURIComponent(userId)}/esi-exclusion`,
    {
      method: "PUT",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ excluded }),
      signal,
    },
  );
}

export function fetchTdsConfig(token: string, signal?: AbortSignal): Promise<TdsConfigView> {
  return apiFetch<TdsConfigView>("/api/v1/payroll/tds-config", {
    headers: { Authorization: `Bearer ${token}` },
    signal,
  });
}

/** ── Settings and month status (28-3, 28-4) ───────────────────────────── */

/** The company's one divisor setting. `GET /payroll/settings` answers for any
 *  company admin; saving the current value changes nothing (no audit). */
export function fetchSettings(token: string, signal?: AbortSignal): Promise<PayrollSettingsView> {
  return apiFetch<PayrollSettingsView>("/api/v1/payroll/settings", {
    headers: { Authorization: `Bearer ${token}` },
    signal,
  });
}

export function saveSettings(
  token: string,
  divisorConvention: DivisorConvention,
  signal?: AbortSignal,
): Promise<PayrollSettingsView> {
  return apiFetch<PayrollSettingsView>("/api/v1/payroll/settings", {
    method: "PUT",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ divisorConvention }),
    signal,
  });
}

/** The salary month the company is on — the Runs tab asks this first and never
 *  decides a month from its own clock. */
export function fetchCurrentMonthStatus(
  token: string,
  signal?: AbortSignal,
): Promise<PayrollMonthStatusView> {
  return apiFetch<PayrollMonthStatusView>("/api/v1/payroll/months/current", {
    headers: { Authorization: `Bearer ${token}` },
    signal,
  });
}

/** One named month (Salary History opens a past month with this). */
export function fetchMonthStatus(
  token: string,
  month: string,
  signal?: AbortSignal,
): Promise<PayrollMonthStatusView> {
  return apiFetch<PayrollMonthStatusView>(`/api/v1/payroll/months/${encodeURIComponent(month)}`, {
    headers: { Authorization: `Bearer ${token}` },
    signal,
  });
}

/** ── Employment data (23-1) ───────────────────────────────────────────── */

export function fetchEmployment(
  token: string,
  userId: string,
  signal?: AbortSignal,
): Promise<EmploymentView> {
  return apiFetch<EmploymentView>(`/api/v1/members/${encodeURIComponent(userId)}/employment`, {
    headers: { Authorization: `Bearer ${token}` },
    signal,
  });
}

/** The employment save is tri-state on the wire (absent = leave alone,
 *  `null` = clear — the BE's clear verb for every field; shaped fields like
 *  dates, PAN and IFSC refuse an empty string outright). The dialog builds
 *  the body by diffing against the loaded row and the resource action turns
 *  an emptied touched field into `null`, so a field the owner never touched
 *  is never sent, and `employeeCode` — which refuses to clear — is guarded
 *  before send. */
export type EmploymentPatch = Partial<
  Omit<EmploymentView, "userId" | "employeeCode"> & { employeeCode?: string }
>;

export function saveEmployment(
  token: string,
  userId: string,
  body: EmploymentPatch,
  signal?: AbortSignal,
): Promise<EmploymentView> {
  return apiFetch<EmploymentView>(`/api/v1/members/${encodeURIComponent(userId)}/employment`, {
    method: "PATCH",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
}
