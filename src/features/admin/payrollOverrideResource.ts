import type { RunOverrideRowView } from "./payrollRunApi";

/**
 * The dialog's selection check. When the owner picks an employee and an
 * amount type, the dialog asks this resource what is stored for that pair —
 * the page's month list can be stale by then, and a stale amount is exactly
 * what the owner must not see. A resource route, not ad-hoc fetching: the
 * read stays in a loader, like every other read on the page.
 */
export const PAYROLL_OVERRIDE_RESOURCE_PATH = "/admin/company/payroll/override";

export type PayrollOverrideLookup =
  { state: "ok"; override: RunOverrideRowView | null } | { state: "error" };
