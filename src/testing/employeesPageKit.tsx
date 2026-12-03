import { afterAll, afterEach, beforeAll, beforeEach } from "bun:test";
import { cleanup, render } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { routes } from "../app/routes";
import { writeSession } from "../services/session";
import { resetToastsForTests } from "../components/ui/toastStore";
import {
  clearApiBase,
  installFetchMock,
  jsonResponse,
  restoreFetchMock,
  sentRequests,
  setRespond,
  useApiBase,
} from "./fetchMock";

// Shared fixtures for the Employees page tests: an honest fake of
// /members/page (it filters, sorts nothing, pages and counts like the API),
// the owner's session, and the router render. The API's search parameter is
// `search`; the address's `q` is mapped onto it by fetchMembersPage.

export type Row = ReturnType<typeof row>;

export function row(
  userId: string,
  name: string | null,
  role: string,
  status: string,
  canCreateJobs = false,
  jobApprovalRequired = false,
  email: string | null = null,
) {
  return {
    userId,
    name,
    email,
    countryCode: "+91",
    phoneNumber: "9800000000",
    employeeCode: `E-${userId}`,
    role,
    status,
    createdAt: "2026-01-01T00:00:00Z",
    canCreateJobs,
    jobApprovalRequired,
    // Story 28-2/28-5 — the real owner flag the pills and the "(Owner)" mark
    // follow. Tests set it on the one owner row they seed.
    isOwner: false as boolean,
    // Epic 24 — the shipped hierarchy fields. Tests override them per case.
    managerId: null as string | null,
    managerName: null as string | null,
    chain: [] as Array<{ userId: string; name: string }>,
    headcount: 0,
    directReports: 0,
  };
}

const OWNER = {
  id: "u-owner",
  role: "company_admin",
  name: "Ravi Kumar",
  platformAdmin: false,
  email: null,
  countryCode: "+91",
  phoneNumber: "9900000001",
  employeeCode: null,
  status: "active",
};

/** The team the fake serves. Tests replace `team.rows` before rendering. */
export const team: { rows: Row[] } = { rows: [] };

function defaultRows(): Row[] {
  return [
    row("u-owner", "Ravi Kumar", "company_admin", "active"),
    row("u-a", "Asha V", "employee", "active", true, true),
    row("u-b", "Bunty R", "employee", "active"),
    row("u-c", "Chitra D", "employee", "active", true, false),
    row("u-v", "Vikas T", "viewer", "active"),
    row("u-m", "Meera Joshi", "employee", "invited"),
    row("u-d", "Dinesh P", "employee", "deactivated"),
  ];
}

function stats(rows: Row[]) {
  const count = (pred: (r: Row) => boolean) => rows.filter(pred).length;
  return {
    total: rows.length,
    active: count((r) => r.status === "active"),
    invited: count((r) => r.status === "invited"),
    deactivated: count((r) => r.status === "deactivated"),
    needsApproval: count((r) => r.status === "active" && r.canCreateJobs && r.jobApprovalRequired),
    byRole: {
      all: rows.length,
      company_admin: count((r) => r.role === "company_admin"),
      employee: count((r) => r.role === "employee"),
      viewer: count((r) => r.role === "viewer"),
    },
    byJobSetting: {
      all: rows.length,
      off: count((r) => !r.canCreateJobs),
      createOnly: count((r) => r.canCreateJobs && !r.jobApprovalRequired),
      approval: count((r) => r.canCreateJobs && r.jobApprovalRequired),
    },
  };
}

/** The honest fake: the page of the filtered list, with the same counts. */
export function pageOf(params: URLSearchParams, rows: Row[]) {
  const pageSize = Number(params.get("pageSize") ?? "10");
  const page = Number(params.get("page") ?? "1");
  const matched = rows.filter((r) => {
    const q = (params.get("search") ?? "").toLowerCase();
    if (q !== "" && !(r.name ?? "").toLowerCase().includes(q)) return false;
    const status = params.get("status");
    if (status !== null && status !== "all" && r.status !== status) return false;
    const role = params.get("role");
    if (role !== null && role !== "all" && r.role !== role) return false;
    return true;
  });
  const pages = Math.max(1, Math.ceil(matched.length / pageSize));
  const data = matched.slice((page - 1) * pageSize, page * pageSize);
  return { data, total: matched.length, page, pageSize, pages, stats: stats(rows) };
}

export function standard(url: string): Response {
  const parsed = new URL(url, "http://localhost");
  if (parsed.pathname.endsWith("/users/me")) return jsonResponse(OWNER);
  if (parsed.pathname.endsWith("/members/page"))
    return jsonResponse(pageOf(parsed.searchParams, team.rows));
  if (parsed.pathname.endsWith("/members")) return jsonResponse(team.rows);
  // The employees page reads the live pending-jobs count for its fourth tile.
  if (parsed.pathname.endsWith("/jobs/page"))
    return jsonResponse({
      data: [],
      total: 0,
      page: 1,
      pageSize: 1,
      pages: 0,
      stats: {
        total: 0,
        scheduled: 0,
        inProgress: 0,
        pendingApproval: 0,
        completed: 0,
        cancelled: 0,
        rejected: 0,
        completed30d: 0,
      },
    });
  return jsonResponse([]);
}

export function renderAt(path: string): ReturnType<typeof createMemoryRouter> {
  writeSession({ token: "tok-1", name: "Ravi" });
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(<RouterProvider router={router} />);
  return router;
}

export function lastPageRequest(): URL {
  const sent = sentRequests().filter((r) => r.url.includes("/members/page"));
  const last = sent[sent.length - 1];
  if (last === undefined) throw new Error("no /members/page request was sent");
  return new URL(last.url, "http://localhost");
}

/** Registers the shared setup and teardown for an Employees page test file. */
export function setUpEmployeesPageTests(): void {
  beforeAll(() => useApiBase());
  afterAll(() => clearApiBase());
  beforeEach(() => {
    installFetchMock();
    team.rows = defaultRows();
    setRespond(standard);
    // The resend cell now announces through the toast layer — module state
    // that must not leak one test's outcome into the next.
    resetToastsForTests();
  });
  afterEach(() => {
    restoreFetchMock();
    window.localStorage.clear();
    cleanup();
    resetToastsForTests();
  });
}
