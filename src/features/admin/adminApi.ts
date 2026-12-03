import { apiFetch } from "../../services/api";
import type { LookupResponse } from "./dossier-types";

/**
 * Clients for the staff-only admin endpoints (the Inspect and Account
 * sections). Every call goes through apiFetch, so timeouts, correlation
 * headers and the error_code envelope are uniform.
 */

/** One company subscription as `/users/me` sends it. Optional fields keep an
 *  older backend from breaking the console during a rollout. */
export type SubscriptionSnapshot = {
  validUntil: string | null;
  planName?: string;
  billingCycle?: string;
  autoRenews?: boolean;
  /** Server-resolved from `validUntil` and the server clock. */
  access?: "active" | "expired";
  /** Whole days until the plan ends; null with no date/expired. */
  daysLeft?: number | null;
  /** Access is active and 7 days or fewer are left. */
  renewalDue?: boolean;
  /** Owner-only while the trial window is live. */
  trial?: {
    endsAt: string;
    welcomeSeen: boolean;
  } | null;
};

import type { EmploymentView } from "./payrollViews";

export type CurrentUser = {
  id: string;
  name: string | null;
  role: string | null;
  platformAdmin: boolean;
  email: string | null;
  countryCode: string;
  phoneNumber: string;
  employeeCode: string | null;
  status: string | null;
  /** Short-lived link to the person's own photo, or null. Optional so an
   *  older backend never breaks the shape. */
  avatarUrl?: string | null;
  /** The caller's own employment record (personal + read-only payroll
   *  fields). Null/absent for Fenzit staff and a person with no membership. */
  employment?: EmploymentView | null;
  /** The company's subscription end; null when there is no company or no date.
   *  The 2026-11-27 exec dashboard also reads the plan facts (tenants columns
   *  via /users/me) — optional so an older backend never breaks this shape. */
  subscription?: SubscriptionSnapshot | null;
  /** The caller's own company, from their membership — never a header the
   *  browser chose. `/users/me` sends it for a company admin and an employee;
   *  optional so an older backend never breaks this shape, and null/absent
   *  means the page must not run company-scoped work. */
  tenant?: {
    id: string;
    companyName?: string;
    gstin?: string | null;
    address?: string | null;
    stateCode?: string;
    upiVpa?: string | null;
    logoUrl?: string | null;
    businessTypes?: Array<{ code: string; label: string }>;
  } | null;
  /** Epic 22 (CAP-1) — the employee's own job switches. Present for
   *  employees; absent (undefined) on other shapes of the profile. Display
   *  truth only — the create endpoint re-checks server-side. */
  canCreateJobs?: boolean;
  jobApprovalRequired?: boolean;
  /** Story 28-2 — true only for the company owner. Optional so an older
   *  backend never breaks the shape; absent reads as "not the owner". */
  isOwner?: boolean;
};

/** GET /api/v1/users/me on fenzit-be. Needs the signed-in token. */
export function fetchCurrentUser(token: string, signal?: AbortSignal): Promise<CurrentUser> {
  return apiFetch<CurrentUser>("/api/v1/users/me", {
    headers: {
      Authorization: `Bearer ${token}`,
      // Which client made this call ('web' here, 'app' from fenzit-app).
      "X-Client": "web",
    },
    signal,
  });
}

/** Exact-phone dossier. 404 (RESOURCE_NOT_FOUND) means no person has the number. */
export function lookupUser(
  token: string,
  phone: string,
  signal?: AbortSignal,
): Promise<LookupResponse> {
  return apiFetch<LookupResponse>(`/api/v1/admin/users/lookup?phone=${encodeURIComponent(phone)}`, {
    headers: { Authorization: `Bearer ${token}` },
    signal,
  });
}

/** Promote (true) or demote (false) the platform-admin staff flag. */
export function setPlatformAdminFlag(
  token: string,
  userId: string,
  value: boolean,
): Promise<{ userId: string; platformAdmin: boolean }> {
  return apiFetch<{ userId: string; platformAdmin: boolean }>(
    `/api/v1/admin/users/${userId}/platform-admin`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ value }),
    },
  );
}

/** Disable or re-enable an account through the existing staff endpoints. */
export function setUserDisabled(
  token: string,
  userId: string,
  disabled: boolean,
): Promise<{ userId: string; disabled: boolean }> {
  return apiFetch<{ userId: string; disabled: boolean }>(
    `/api/v1/admin/users/${userId}/${disabled ? "disable" : "enable"}`,
    { method: "POST", headers: { Authorization: `Bearer ${token}` } },
  );
}
