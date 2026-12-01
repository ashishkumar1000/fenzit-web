import { apiFetch } from "../../../services/api";

/**
 * The employee-app availability surface (SPEC-employee-app-visibility).
 * Seven fixed components; a company value and an optional per-person override,
 * resolved by the server as `override ?? company ?? catalog default`.
 */
export const APP_MODULE_KEYS = [
  "apply_leave",
  "shift_location_policy",
  "my_month",
  "leave_history",
  "payslips",
  "your_team",
  "create_jobs",
] as const;

export type AppModuleKey = (typeof APP_MODULE_KEYS)[number];

export function isAppModuleKey(value: string): value is AppModuleKey {
  return (APP_MODULE_KEYS as readonly string[]).includes(value);
}

export interface AppModuleSettingRow {
  key: AppModuleKey;
  label: string;
  description: string;
  defaultEnabled: boolean;
  companyEnabled: boolean;
  overrideCount: number;
}

export interface AppModuleSettings {
  modules: AppModuleSettingRow[];
  managersWithReports: Array<{
    userId: string;
    name: string | null;
    directReports: number;
  }>;
}

export type AppModuleMap = Record<AppModuleKey, boolean>;

export interface AppModuleMemberRow {
  membershipId: string;
  userId: string;
  name: string | null;
  employeeCode: string;
  status: "invited" | "active" | "deactivated" | "removed";
  overrides: Partial<Record<AppModuleKey, boolean>>;
  effective: AppModuleMap;
}

export interface AppModuleMembersPage {
  rows: AppModuleMemberRow[];
  total: number;
  page: number;
  pageSize: number;
}

export interface AppModuleMemberDetail {
  membershipId: string;
  userId: string;
  name: string | null;
  employeeCode: string;
  role: string;
  status: string;
  modules: Array<{
    key: AppModuleKey;
    label: string;
    companyEnabled: boolean;
    overrideEnabled: boolean | null;
    effective: boolean;
    updatedAt: string | null;
    updatedBy: string | null;
    updatedByName: string | null;
  }>;
}

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

export function fetchAppModuleSettings(
  token: string,
  signal?: AbortSignal,
): Promise<AppModuleSettings> {
  return apiFetch<AppModuleSettings>("/api/v1/app-modules/settings", {
    headers: auth(token),
    signal,
  });
}

export function fetchAppModuleMembers(
  token: string,
  query: { q?: string; page?: number; pageSize?: number },
  signal?: AbortSignal,
): Promise<AppModuleMembersPage> {
  const params = new URLSearchParams();
  if (query.q !== undefined && query.q !== "") params.set("q", query.q);
  if (query.page !== undefined) params.set("page", String(query.page));
  if (query.pageSize !== undefined) params.set("pageSize", String(query.pageSize));
  const suffix = params.toString();
  return apiFetch<AppModuleMembersPage>(
    `/api/v1/app-modules/members${suffix === "" ? "" : `?${suffix}`}`,
    { headers: auth(token), signal },
  );
}

export function fetchAppModuleMember(
  token: string,
  userId: string,
  signal?: AbortSignal,
): Promise<AppModuleMemberDetail> {
  return apiFetch<AppModuleMemberDetail>(
    `/api/v1/app-modules/members/${encodeURIComponent(userId)}`,
    { headers: auth(token), signal },
  );
}

export function saveCompanyModule(
  token: string,
  moduleKey: AppModuleKey,
  enabled: boolean,
  signal?: AbortSignal,
): Promise<{ moduleKey: AppModuleKey; enabled: boolean }> {
  return apiFetch<{ moduleKey: AppModuleKey; enabled: boolean }>("/api/v1/app-modules/global", {
    method: "PUT",
    headers: { ...auth(token), "Content-Type": "application/json" },
    body: JSON.stringify({ moduleKey, enabled }),
    signal,
  });
}

export function saveMemberModule(
  token: string,
  userId: string,
  moduleKey: AppModuleKey,
  enabled: boolean | null,
  signal?: AbortSignal,
): Promise<{ moduleKey: AppModuleKey; enabled: boolean | null }> {
  return apiFetch<{ moduleKey: AppModuleKey; enabled: boolean | null }>(
    `/api/v1/members/${encodeURIComponent(userId)}/app-modules`,
    {
      method: "PUT",
      headers: { ...auth(token), "Content-Type": "application/json" },
      body: JSON.stringify({ moduleKey, enabled }),
      signal,
    },
  );
}
