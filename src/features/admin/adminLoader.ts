import { redirect, type LoaderFunctionArgs } from "react-router";
import { ApiError } from "../../services/api";
import { clearSession, readSession } from "../../services/session";
import { readLeaveSummaryCached } from "./leaveSummaryCache";
import { invalidateIdentityCache, readCurrentUserCached } from "./identityCache";
import type { CurrentUser } from "./adminApi";

export type ConsoleRole = "staff" | "owner" | "member";

/** The company subscription as the console consumes it, normalised from
 *  `/users/me` at the loader boundary. Optional wire fields become explicit
 *  values here, so no component has to guess — and an older backend that sends
 *  no `access`/`trial` degrades to "active, not a trial" instead of a fake
 *  state with no date. */
export interface ConsoleSubscription {
  validUntil: string | null;
  planName: string;
  billingCycle: string;
  autoRenews: boolean;
  /** Server-resolved access; derived from the date only when the backend does
   *  not send it. */
  access: "active" | "expired";
  /** Whole days left; null with no date or once expired. */
  daysLeft: number | null;
  /** Access is active and 7 days or fewer are left. */
  renewalDue: boolean;
  /** Owner-only while the trial window is live. */
  trial: { endsAt: string; welcomeSeen: boolean } | null;
}

/** A last-resort expiry read for an older backend: the server is the truth,
 *  this only keeps the block working during a rollout. */
export function legacyExpired(validUntil: string | null): boolean {
  if (validUntil === null) return false;
  const until = Date.parse(validUntil);
  // `<=` matches the server rule (`now >= validUntil`): the instant of expiry
  // is already expired.
  return Number.isFinite(until) && until <= Date.now();
}

export function toConsoleSubscription(me: CurrentUser): ConsoleSubscription {
  const snapshot = me.subscription ?? null;
  const validUntil = snapshot?.validUntil ?? null;
  return {
    validUntil,
    planName: snapshot?.planName ?? "Enterprise",
    billingCycle: snapshot?.billingCycle ?? "Annual",
    autoRenews: snapshot?.autoRenews ?? true,
    access: snapshot?.access ?? (legacyExpired(validUntil) ? "expired" : "active"),
    daysLeft: snapshot?.daysLeft ?? null,
    renewalDue: snapshot?.renewalDue ?? false,
    trial: snapshot?.trial ?? null,
  };
}

export type AdminLayoutData =
  | {
      status: "ok";
      name: string | null;
      role: ConsoleRole;
      /** The signed-in user, so a new sign-in remounts the trial surfaces. */
      userId: string;
      /** The signed-in person's own photo, for the sidebar chip. */
      avatarUrl: string | null;
      /** The signed-in person's company identity for the sidebar row, or null
       *  for Fenzit staff / a person with no company. */
      companyName: string | null;
      companyLogoUrl: string | null;
      /** The whole subscription snapshot, resolved on the server. */
      subscription: ConsoleSubscription;
      /** The Leave sidebar badge's count — null when unknown (non-owner, a
       *  failed summary read) so the badge simply doesn't render. */
      pendingLeaves: number | null;
      /** Story 28-2/28-5 — true only for the real company owner. The heading
       *  pills read it; every other company admin reads "Admin". */
      isOwner: boolean;
    }
  | {
      /** Owner only: the company's access has ended. The shell renders the
       *  full-page block instead of the console; members and staff never land
       *  here. */
      status: "blocked";
      name: string | null;
      /** The plan end the block names, or null when none is stored. */
      endedOn: string | null;
    }
  | { status: "failed" };

export interface SectionLink {
  to: string;
  label: string;
  /** A row the design shows but the console cannot open yet — rendered as a
   *  muted, non-interactive item with the reason in its tooltip. */
  disabled?: boolean;
}

/** Staff sees everything; an owner sees the company; a member sees their own
 *  profile and their own jobs — the jobs list self-scopes on the server. */
export function consoleRole(me: CurrentUser): ConsoleRole {
  if (me.platformAdmin) return "staff";
  if (me.role === "company_admin") return "owner";
  return "member";
}

export function sectionsFor(role: ConsoleRole): SectionLink[] {
  if (role === "staff") {
    return [
      { to: "/admin/inspect", label: "Inspect Person" },
      { to: "/admin/account", label: "Account Details" },
      { to: "/admin/reports", label: "Reports" },
      { to: "/admin/deletion-requests", label: "Delete Requests" },
      { to: "/admin/config", label: "App Settings" },
      // Every role has its own Settings → Profile page (2026-12-02).
      { to: "/admin/settings", label: "Settings" },
      { to: "/admin/help", label: "Help & Support" },
    ];
  }
  if (role === "owner") {
    return [
      { to: "/admin/company", label: "Overview" },
      { to: "/admin/company/customers", label: "Customers" },
      { to: "/admin/company/employees", label: "Employees" },
      { to: "/admin/company/payroll", label: "Salary" },
      { to: "/admin/company/jobs", label: "Jobs" },
      { to: "/admin/company/holidays", label: "Holidays" },
      { to: "/admin/company/leave", label: "Leave" },
      { to: "/admin/company/attendance", label: "Attendance" },
      { to: "/admin/settings", label: "Settings" },
      { to: "/admin/help", label: "Help & Support" },
    ];
  }
  return [
    { to: "/admin/me", label: "My Details" },
    { to: "/admin/company/jobs", label: "Jobs" },
    // The person's own profile lives in Settings → Profile (2026-12-02).
    { to: "/admin/settings", label: "Settings" },
    { to: "/admin/help", label: "Help & Support" },
  ];
}

/** The sidebar's nav clusters: a small caption over its links (null caption
 *  = the cluster stands alone). Only the owner sidebar groups — staff and
 *  member lists are short enough to read as one column. The flat list stays
 *  in `sectionsFor` for anything that walks every section. */
export interface SectionGroup {
  caption: string | null;
  links: SectionLink[];
}

export function sectionGroupsFor(role: ConsoleRole): SectionGroup[] {
  if (role !== "owner") {
    return [{ caption: null, links: sectionsFor(role) }];
  }
  const byTo = new Map(sectionsFor(role).map((section) => [section.to, section]));
  const pick = (tos: string[]): SectionLink[] =>
    tos.flatMap((to) => {
      const section = byTo.get(to);
      return section ? [section] : [];
    });
  return [
    { caption: null, links: pick(["/admin/company"]) },
    { caption: "Business", links: pick(["/admin/company/customers", "/admin/company/jobs"]) },
    {
      caption: "Team",
      links: pick([
        "/admin/company/employees",
        "/admin/company/leave",
        "/admin/company/attendance",
        "/admin/company/holidays",
      ]),
    },
    { caption: "Payroll", links: pick(["/admin/company/payroll"]) },
    {
      caption: "Preferences",
      links: pick(["/admin/settings", "/admin/help"]),
    },
  ];
}

/** The sidebar's Leave badge: the tenant's pending requests, riding the same
 *  summary read the requests tab uses — through the module's shared cache,
 *  so the parallel layout+child loader pair is one network call. Any failure
 *  on this cosmetic read costs the badge only — except a dead session (401),
 *  which still reaches the loader's login redirect; a permission-shaped 403
 *  never logs anyone out. An abort shows up only in the catch — the shared
 *  fetch carries no signal (one navigation's abort must not kill another
 *  loader's read) — and rethrows there so the router drops the result it
 *  would have dropped anyway. */
async function pendingLeavesOrNull(token: string, signal: AbortSignal): Promise<number | null> {
  try {
    const summary = await readLeaveSummaryCached(token);
    return summary.counts?.pending ?? null;
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) throw error;
    if (signal.aborted) throw error;
    return null;
  }
}

/** The sign-in is no longer valid, so the session must go before redirecting. */
export function isAuthError(error: unknown): boolean {
  return error instanceof ApiError && (error.status === 401 || error.status === 403);
}

export async function loadMe(request: Request): Promise<{ token: string; me: CurrentUser }> {
  const session = readSession();
  if (session === null) {
    throw redirect("/login");
  }
  // A navigation already superseded does not start the shared read; the read
  // itself carries no caller signal — it may serve another loader mid-flight
  // (the shared-fetch rule, same as the leave summary cache).
  if (request.signal.aborted) throw new DOMException("Aborted", "AbortError");
  // CAP-8: the identity rides the shared 30s cache, so the layout loader's
  // access check and every requireConsoleRole in the same burst share one
  // /users/me read.
  const me = await readCurrentUserCached(session.token);
  return { token: session.token, me };
}

export async function adminLoader({ request }: LoaderFunctionArgs): Promise<AdminLayoutData> {
  try {
    const { me, token } = await loadMe(request);
    const role = consoleRole(me);
    const subscription = toConsoleSubscription(me);
    // The owner is the only role whose access ends the console: an employee's
    // app and console keep working, and Fenzit staff are never blocked.
    if (role === "owner" && subscription.access === "expired") {
      return { status: "blocked", name: me.name, endedOn: subscription.validUntil };
    }
    // Owners only — no Leave section, no summary read. The count refreshes
    // whenever this layout loader re-runs: a submission anywhere in the
    // console (a decision's fetcher post) is a revalidation, and the
    // layout's shouldRevalidate lets submissions through, so a decision
    // updates the badge in the same sweep.
    const pendingLeaves =
      role === "owner" ? await pendingLeavesOrNull(token, request.signal) : null;
    return {
      status: "ok",
      name: me.name,
      role,
      userId: me.id,
      avatarUrl: me.avatarUrl ?? null,
      companyName: me.tenant?.companyName ?? null,
      companyLogoUrl: me.tenant?.logoUrl ?? null,
      subscription,
      pendingLeaves,
      isOwner: me.isOwner === true,
    };
  } catch (error) {
    // A redirect thrown deeper down (no session) is navigation, not a failure.
    if (error instanceof Response) throw error;
    if (isAuthError(error)) {
      clearSession();
      // The token died under the access check — nothing it fetched may be
      // trusted past this point.
      invalidateIdentityCache();
      throw redirect("/login");
    }
    // A cancelled navigation is not a failed access check, so it is not shown as one.
    if (request.signal.aborted) {
      throw error;
    }
    return { status: "failed" };
  }
}

/**
 * Child-section loaders ask for the caller's role and refuse sections it does
 * not cover by going home — the layout tabs never render a refused link, this
 * guards a hand-typed URL.
 */
export async function requireConsoleRole(
  request: Request,
  roles: ConsoleRole[],
): Promise<{ token: string; me: CurrentUser }> {
  const { token, me } = await loadMe(request);
  if (!roles.includes(consoleRole(me))) {
    // Say why, instead of dropping the owner on the overview with no
    // explanation: the shell reads this and shows one line.
    const attempted = new URL(request.url).pathname;
    throw redirect(`/admin?denied=${encodeURIComponent(attempted)}`);
  }
  return { token, me };
}
