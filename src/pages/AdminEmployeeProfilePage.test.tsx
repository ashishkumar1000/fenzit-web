import { describe, expect, it, beforeAll, afterAll, afterEach, beforeEach } from "bun:test";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { routes } from "../app/routes";
import { writeSession } from "../services/session";
import {
  clearApiBase,
  installFetchMock,
  jsonResponse,
  restoreFetchMock,
  sentRequests,
  setRespond,
  useApiBase,
} from "../testing/fetchMock";
import { resetLeaveSummaryCacheForTests } from "../features/admin/leaveSummaryCache";
import { MASTER_RECORD_FIELDS } from "../features/admin/employeeProfileLabels";
import { fmtDay, istFirstOfMonth } from "../features/admin/format";

/**
 * The employee profile page's contract: the address's tab picks the section
 * and only that section's data is fetched; a stale id lands on the honest
 * not-found state (never a failed page); deactivate posts to the route's own
 * action and the reloaded page shows the new status; the owner's own profile
 * never offers Deactivate.
 */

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

/** The member the profile reads — tests flip `status` for the activate flow. */
const state: {
  member: Record<string, unknown>;
  employment: Record<string, unknown>;
  punches: Array<Record<string, unknown>>;
} = {
  member: {},
  employment: {},
  punches: [],
};

function memberProfile(): Record<string, unknown> {
  return {
    userId: state.member.userId,
    membershipId: `m-${String(state.member.userId)}`,
    name: "Asha V",
    email: "asha@example.com",
    countryCode: "+91",
    phoneNumber: "9800000002",
    employeeCode: "EMP-002",
    role: (state.member.role as string | undefined) ?? "employee",
    isOwner: state.member.isOwner === true,
    status: state.member.status,
    createdAt: "2026-01-01T00:00:00Z",
    avatarUrl: null,
    canCreateJobs:
      state.member.canCreateJobs === undefined ? true : state.member.canCreateJobs === true,
    jobApprovalRequired:
      state.member.jobApprovalRequired === undefined
        ? true
        : state.member.jobApprovalRequired === true,
    managerId: null,
    managerName: null,
    chain: [],
    headcount: 0,
    directReports: 0,
    skills: [
      { id: "s-1", name: "Pipe Leak Repair" },
      { id: "s-2", name: "Drain Cleaning & Unclog" },
    ],
  };
}

function employmentRow() {
  return {
    userId: state.member.userId,
    employeeCode: "EMP-002",
    joinDate: "2026-01-15",
    exitDate: null,
    pan: null,
    dateOfBirth: null,
    fatherName: null,
    motherName: null,
    spouseName: null,
    pfAccountNumber: null,
    uanNumber: null,
    designation: "Senior plumber",
    department: null,
    bankAccountNumber: null,
    ifscCode: null,
    bankName: null,
  };
}

function jobsPage() {
  const job = (n: number, status: string) => ({
    id: `j-${n}`,
    jobNumber: `JB-2026-000${n}`,
    status,
    priority: "normal",
    scheduledStart: "2026-11-14T09:30:00Z",
    currentStep: null,
    skill: { id: "s-1", name: "Pipe Leak Repair" },
    technician: { id: state.member.userId, name: "Asha V" },
    customer: { id: "c-1", name: "Ravi Traders" },
    description: null,
    serviceLocation: "Cp, 110001, New Delhi",
    completedAt: null,
    createdAt: "2026-11-01T00:00:00Z",
    decidedAt: null,
    rejectionReason: null,
    currentStepIndex: null,
    workflowTemplate: null,
  });
  return {
    data: [job(9, "in_progress"), job(8, "completed"), job(10, "scheduled")],
    total: 3,
    page: 1,
    pageSize: 50,
    pages: 1,
    stats: {
      total: 3,
      scheduled: 1,
      inProgress: 1,
      pendingApproval: 0,
      completed: 1,
      cancelled: 0,
      rejected: 0,
      completed30d: 1,
    },
  };
}

function route(url: string): Response {
  const parsed = new URL(url, "http://localhost");
  const path = parsed.pathname;
  if (path.endsWith("/users/me")) return jsonResponse(OWNER);
  // The roster read (Epic 24): the header's chain mark and the manager
  // picker's candidates. The one member is the person being viewed.
  if (path.endsWith("/members")) return jsonResponse([memberProfile()]);
  if (path.endsWith(`/members/${state.member.userId}`)) return jsonResponse(memberProfile());
  if (path.endsWith(`/members/${state.member.userId}/employment`))
    return jsonResponse(employmentRow());
  if (path.endsWith(`/members/${state.member.userId}/active`)) {
    const activeRequests = sentRequests().filter((r) => r.url.endsWith("/members/u-a/active"));
    const patchBody = activeRequests[activeRequests.length - 1]?.body as
      Record<string, unknown> | undefined;
    state.member.status = patchBody?.["active"] === true ? "active" : "deactivated";
    return jsonResponse({ userId: state.member.userId, status: state.member.status });
  }
  if (path.endsWith("/jobs/page")) return jsonResponse(jobsPage());
  if (path.endsWith("/attendance/enrolments"))
    return jsonResponse([
      {
        employeeId: "u-a",
        memberStatus: state.member.status,
        attendanceEnabled: true,
        attendanceAccess: "active",
        attendanceStartDate: "2026-01-16",
        officeId: "o-1",
        officeName: "Jha home",
      },
    ]);
  if (path.endsWith("/attendance/offices/o-1"))
    return jsonResponse({
      id: "o-1",
      name: "Jha home",
      radiusM: 200,
      formattedAddress: "H1/104B, Block H, Vikaspuri, Delhi, 110018, India",
      rules: [
        {
          startTime: "09:30",
          endTime: "18:30",
          lateCutoffMinutes: 15,
          fullDayHours: 8,
          halfDayHours: 4,
          validFrom: "2026-01-01",
          validTo: null,
        },
      ],
    });
  if (path.endsWith("/attendance/punches"))
    return jsonResponse({
      employeeId: "u-a",
      from: parsed.searchParams.get("from"),
      to: parsed.searchParams.get("to"),
      today: "2026-11-21",
      punches: state.punches,
    });
  if (path.endsWith("/attendance/leave/u-a/balances"))
    return jsonResponse([
      {
        typeId: "lt-1",
        code: "earned",
        name: "Earned Leave",
        accrualMode: "monthly",
        accrualDays: 1,
        enabled: true,
        remaining: 2,
      },
    ]);
  if (path.endsWith("/attendance/leave/summary"))
    return jsonResponse({
      activeEmployees: 10,
      counts: { pending: 1, approved: 0, revoked: 0, cancelled: 0, rejected: 0 },
    });
  if (path.endsWith("/attendance/leave") && parsed.searchParams.get("employeeId") !== null)
    return jsonResponse({ data: [], nextCursor: null, hasMore: false });
  if (path.endsWith("/payroll/payslips")) return jsonResponse([]);
  if (path.endsWith(`/members/${state.member.userId}/salary-structures`))
    // The empty-structures state is built from the BE's 404 (no structure
    // yet) — the fake must answer it, never a lying 200.
    return jsonResponse({ error_code: "RESOURCE_NOT_FOUND", message: "gone" }, 404);
  // Anything unmocked is a 404 envelope, not a success-shaped `{}` that
  // could quietly stand in for real data.
  return jsonResponse({ error_code: "RESOURCE_NOT_FOUND", message: "not mocked" }, 404);
}

function renderAt(path: string): ReturnType<typeof createMemoryRouter> {
  writeSession({ token: "tok-1", name: "Ravi" });
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(<RouterProvider router={router} />);
  return router;
}

beforeAll(() => useApiBase());
afterAll(() => clearApiBase());
beforeEach(() => {
  installFetchMock();
  // The shared summary cache is module state — one test's answer must
  // never serve the next test's badge.
  resetLeaveSummaryCacheForTests();
  state.member = { userId: "u-a", status: "active" };
  state.punches = [];
  setRespond(route);
});
afterEach(() => {
  restoreFetchMock();
  window.localStorage.clear();
  cleanup();
});

describe("Employee profile: the tabs fetch only their own section", () => {
  it("opens on Profile and asks only for the member and their employment", async () => {
    renderAt("/admin/company/employees/u-a");
    await screen.findByText("Date of Birth");
    expect(document.title).toBe("Asha V · Profile · Fenzit");
    expect(screen.getByRole("heading", { level: 2, name: "Profile" })).toBeTruthy();
    const consoleSkipLink = screen.getByRole("link", { name: "Skip to content" });
    expect(consoleSkipLink.getAttribute("href")).toBe("#console-content");
    const consoleMain = document.getElementById("console-content");
    expect(consoleMain?.tagName).toBe("MAIN");
    expect(consoleMain?.getAttribute("tabindex")).toBe("-1");
    expect(document.querySelectorAll("#console-content")).toHaveLength(1);
    expect(screen.queryByRole("link", { name: "Skip to main content" })).toBeNull();
    expect(document.querySelectorAll('a[href="#main"]')).toHaveLength(0);
    expect(screen.getByText("Pipe Leak Repair")).toBeTruthy();
    expect(
      screen.getByText(
        (_, element) =>
          element?.tagName === "P" &&
          (element?.textContent ?? "").startsWith(
            "Some details are missing. Please add the following information:",
          ),
      ),
    ).toBeTruthy();
    const reads = sentRequests();
    expect(reads.some((r) => r.url.endsWith("/members/u-a/employment"))).toBe(true);
    // No other tab's endpoint fires for the bare address.
    expect(reads.some((r) => r.url.includes("/jobs/page"))).toBe(false);
    expect(reads.some((r) => r.url.includes("/attendance/punches"))).toBe(false);
    // The layout's owner badge reads the leave summary on every mount —
    // that's the sidebar's read, not this page's. Every other leave read
    // (the list, balances, actions) must stay quiet on the bare address.
    expect(
      reads.some(
        (r) => r.url.includes("/attendance/leave") && !r.url.includes("/attendance/leave/summary"),
      ),
    ).toBe(false);
    expect(reads.some((r) => r.url.includes("/payroll/payslips"))).toBe(false);
  });

  it("puts the console title back when the record is left", async () => {
    const router = renderAt("/admin/company/employees/u-a");
    await screen.findByText("Date of Birth");
    expect(document.title).toBe("Asha V · Profile · Fenzit");

    await router.navigate("/admin/company/employees");
    // The record's name must not follow the owner to the next screen.
    await waitFor(() => expect(document.title).not.toContain("Asha V"));
  });

  it("shows the joining date and designation the record holds, not just the editor", async () => {
    renderAt("/admin/company/employees/u-a");
    await screen.findByText("Joining Date");
    expect(screen.getByText("Designation")).toBeTruthy();
    expect(screen.getByText("Senior plumber")).toBeTruthy();
    expect(screen.getByText("15 Jan 2026")).toBeTruthy();
    expect(screen.getByText("Added 1 Jan 2026")).toBeTruthy();
    expect(screen.getByText("+91 98000 00002")).toBeTruthy();
  });

  it("renders every field the record catalogue holds, in its group", async () => {
    renderAt("/admin/company/employees/u-a");
    await screen.findByText("Date of Birth");
    // The grid walks a hand-written group list, so the catalogue — not the
    // list — is the contract: a field with no group would vanish silently.
    for (const field of MASTER_RECORD_FIELDS) {
      expect(screen.getAllByText(field.label).length).toBeGreaterThan(0);
    }
  });

  it("renders the statutory grid as honest Add affordances for empty fields", async () => {
    renderAt("/admin/company/employees/u-a");
    await screen.findByText("Date of Birth");
    expect(screen.getByText("Date of Birth")).toBeTruthy();
    const addButtons = screen.getAllByText("+ Add");
    expect(addButtons.length).toBeGreaterThanOrEqual(9);
  });

  it("copies a tax identifier and confirms it with a toast", async () => {
    const writes: string[] = [];
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: async (text: string) => {
          writes.push(text);
        },
      },
    });
    setRespond((url) =>
      url.endsWith("/members/u-a/employment")
        ? jsonResponse({
            ...employmentRow(),
            pan: "ABCDE1234F",
            pfAccountNumber: "PF-00000001",
            uanNumber: "100000000001",
            ifscCode: "PQAB0001234",
            bankAccountNumber: "500100000000001",
          })
        : route(url),
    );

    renderAt("/admin/company/employees/u-a");
    await screen.findByText("ABCDE1234F");
    fireEvent.click(screen.getByRole("button", { name: "Copy PAN Number" }));

    expect(await screen.findByText("PAN Number copied.")).toBeTruthy();
    await waitFor(() => expect(writes).toEqual(["ABCDE1234F"]));
    // One announcement: the toast. The tile keeps its own name so a screen
    // reader is not told the same copy twice.
    expect(screen.getByRole("button", { name: "Copy PAN Number" })).toBeTruthy();
  });

  it("copies all six identifiers as labelled lines in one action", async () => {
    const writes: string[] = [];
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: async (text: string) => {
          writes.push(text);
        },
      },
    });
    setRespond((url) =>
      url.endsWith("/members/u-a/employment")
        ? jsonResponse({
            ...employmentRow(),
            pan: "ABCDE1234F",
            pfAccountNumber: "PF-00000001",
            uanNumber: "100000000001",
            esiNumber: "1234567890",
            ifscCode: "PQAB0001234",
            bankAccountNumber: "500100000000001",
          })
        : route(url),
    );

    renderAt("/admin/company/employees/u-a");
    await screen.findByText("ABCDE1234F");
    fireEvent.click(screen.getByRole("button", { name: "Copy identifiers" }));

    expect(await screen.findByText("Identifiers copied.")).toBeTruthy();
    await waitFor(() => expect(writes).toHaveLength(1));
    const copied = writes[0] ?? "";
    expect(copied).toContain("PAN Number: ABCDE1234F");
    expect(copied).toContain("ESI Number: 1234567890");
    expect(copied).toContain("Bank Account Number: 500100000000001");
    expect(copied.split("\n")).toHaveLength(6);
  });

  it("speaks a refused copy instead of pretending it worked", async () => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: async () => {
          throw new Error("denied");
        },
      },
    });
    setRespond((url) =>
      url.endsWith("/members/u-a/employment")
        ? jsonResponse({ ...employmentRow(), pan: "ABCDE1234F" })
        : route(url),
    );

    renderAt("/admin/company/employees/u-a");
    await screen.findByText("ABCDE1234F");
    fireEvent.click(screen.getByRole("button", { name: "Copy PAN Number" }));

    expect(await screen.findByText(/Could not copy/)).toBeTruthy();
    expect(screen.queryByText("PAN Number copied.")).toBeNull();
  });

  it("falls back to the selection copy when the async clipboard is refused", async () => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: async () => {
          throw new Error("denied");
        },
      },
    });
    const execCommand = Object.getOwnPropertyDescriptor(document, "execCommand");
    let copied = "";
    Object.defineProperty(document, "execCommand", {
      configurable: true,
      value: (command: string) => {
        expect(command).toBe("copy");
        // The temporary field is the only textarea in the document while
        // the fallback runs.
        copied = (document.querySelector("textarea") as HTMLTextAreaElement | null)?.value ?? "";
        return true;
      },
    });
    try {
      setRespond((url) =>
        url.endsWith("/members/u-a/employment")
          ? jsonResponse({ ...employmentRow(), pan: "ABCDE1234F" })
          : route(url),
      );

      renderAt("/admin/company/employees/u-a");
      await screen.findByText("ABCDE1234F");
      fireEvent.click(screen.getByRole("button", { name: "Copy PAN Number" }));

      expect(await screen.findByText("PAN Number copied.")).toBeTruthy();
      expect(copied).toBe("ABCDE1234F");
      // The invisible field is cleaned up on success too.
      expect(document.querySelectorAll("textarea")).toHaveLength(0);
    } finally {
      if (execCommand === undefined) Reflect.deleteProperty(document, "execCommand");
      else Object.defineProperty(document, "execCommand", execCommand);
    }
  });

  it("the Jobs tab fetches the person's own jobs with the technician scope", async () => {
    renderAt("/admin/company/employees/u-a?tab=jobs");
    await screen.findByText("JB-2026-0009");
    const chipRow = screen.getByText("Total Jobs", { exact: false }).closest("div");
    expect(chipRow?.textContent).toContain("3 Total Jobs");
    expect(chipRow?.textContent).toContain("1 In Progress");
    expect(chipRow?.textContent).toContain("1 Scheduled");
    expect(chipRow?.textContent).toContain("1 Done");
    const jobsReads = sentRequests().filter((r) => r.url.includes("/jobs/page"));
    expect(jobsReads.length).toBe(1);
    expect(jobsReads[0].url).toContain("technicianId=u-a");
    // The other tabs stay quiet.
    expect(sentRequests().some((r) => r.url.endsWith("/members/u-a/employment"))).toBe(false);
    expect(sentRequests().some((r) => r.url.includes("/attendance/punches"))).toBe(false);
  });

  it("does not point an ineligible profile's empty Jobs tab at a hidden Assign Job button", async () => {
    state.member = { userId: "u-a", status: "active", role: "viewer" };
    const empty = {
      ...jobsPage(),
      data: [],
      total: 0,
      pages: 1,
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
    };
    setRespond((url) => {
      const parsed = new URL(url, "http://localhost");
      if (parsed.pathname.endsWith("/jobs/page")) return jsonResponse(empty);
      return route(url);
    });
    renderAt("/admin/company/employees/u-a?tab=jobs");
    expect(await screen.findByText("No jobs assigned yet.")).toBeInTheDocument();
    expect(screen.queryByText(/Assign Job button/)).toBeNull();
    expect(screen.queryByRole("link", { name: "Assign Job" })).toBeNull();
  });

  it("an unknown tab value falls back to Profile", async () => {
    renderAt("/admin/company/employees/u-a?tab=nonsense");
    await screen.findByText("Date of Birth");
    expect(screen.getByRole("heading", { level: 3, name: "Employee Details" })).toBeTruthy();
  });
});

describe("Employee profile: a stale or foreign id", () => {
  it("lands on the honest not-on-the-team state, not a failed page", async () => {
    installFetchMock();
    state.member = { userId: "u-a", status: "active" };
    setRespond((url) => {
      if (new URL(url, "http://localhost").pathname.endsWith("/users/me"))
        return jsonResponse(OWNER);
      if (new URL(url, "http://localhost").pathname.endsWith("/members/u-a"))
        return jsonResponse({ error_code: "RESOURCE_NOT_FOUND", message: "gone" }, 404);
      return jsonResponse({});
    });
    renderAt("/admin/company/employees/u-a");
    await screen.findByText(/no longer in your team/i);
    expect(screen.getByRole("heading", { level: 1, name: "Employee" })).toBeTruthy();
    expect(screen.getByText("Back to All Employees")).toBeTruthy();
    // The layout owns the only main landmark; this state must not nest one.
    expect(screen.getAllByRole("main")).toHaveLength(1);
  });

  it("lands a malformed id on the same state — the BE refuses it with 400, not 404", async () => {
    installFetchMock();
    setRespond((url) => {
      const path = new URL(url, "http://localhost").pathname;
      if (path.endsWith("/users/me")) return jsonResponse(OWNER);
      if (path.endsWith("/members/not-a-uuid"))
        return jsonResponse({ error_code: "VALIDATION_ERROR", message: "not a uuid" }, 400);
      return jsonResponse({});
    });
    renderAt("/admin/company/employees/not-a-uuid");
    await screen.findByText(/no longer in your team/i);
    expect(screen.getByRole("heading", { level: 1, name: "Employee" })).toBeTruthy();
  });

  it("hides the dead-end drawing from screen readers", async () => {
    installFetchMock();
    setRespond((url) => {
      const path = new URL(url, "http://localhost").pathname;
      if (path.endsWith("/users/me")) return jsonResponse(OWNER);
      if (path.endsWith("/members/u-a"))
        return jsonResponse({ error_code: "RESOURCE_NOT_FOUND", message: "gone" }, 404);
      return jsonResponse({});
    });
    renderAt("/admin/company/employees/u-a");
    await screen.findByText(/no longer in your team/i);

    // Decorative only: drawn, but skipped by assistive tech. The message and
    // the way back stay the first things read.
    const stateRegion = screen.getByRole("region", { name: "Employee" });
    const art = stateRegion.querySelector("svg");
    expect(art).not.toBeNull();
    expect(art?.getAttribute("aria-hidden")).toBe("true");
    expect(art?.getAttribute("focusable")).toBe("false");
    expect(art?.getAttribute("viewBox")).toBe("0 0 340 300");
    const back = screen.getByRole("link", { name: "Back to All Employees" });
    expect(
      back.compareDocumentPosition(art as Node) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("draws the same scene when the read failed, so both dead ends look alike", async () => {
    installFetchMock();
    setRespond((url) => {
      const path = new URL(url, "http://localhost").pathname;
      if (path.endsWith("/users/me")) return jsonResponse(OWNER);
      if (path.endsWith("/members/u-a"))
        return jsonResponse({ error_code: "INTERNAL_ERROR", message: "boom" }, 500);
      return jsonResponse({});
    });
    renderAt("/admin/company/employees/u-a");
    await screen.findByText(/could not load this page/i);

    const art = screen.getByRole("region", { name: "Employee" }).querySelector("svg");
    expect(art).not.toBeNull();
    expect(art?.getAttribute("aria-hidden")).toBe("true");
    expect(art?.getAttribute("viewBox")).toBe("0 0 340 300");
    expect(screen.getByRole("button", { name: "Try Again" })).toBeTruthy();
  });
});

describe("Employee profile: moving between employees", () => {
  function otherProfile(userId: string, name: string): Record<string, unknown> {
    return {
      userId,
      name,
      email: null,
      countryCode: "+91",
      phoneNumber: "9800000002",
      employeeCode: "EMP-002",
      role: "employee",
      status: "active",
      createdAt: "2026-01-01T00:00:00Z",
      avatarUrl: null,
      canCreateJobs: true,
      jobApprovalRequired: true,
      skills: [],
    };
  }

  it("refetches when the address moves to another employee with the same tab", async () => {
    installFetchMock();
    state.member = { userId: "u-a", status: "active" };
    setRespond((url) => {
      const path = new URL(url, "http://localhost").pathname;
      if (path.endsWith("/users/me")) return jsonResponse(OWNER);
      if (path.endsWith("/members/u-a")) return jsonResponse(otherProfile("u-a", "Asha A"));
      if (path.endsWith("/members/u-b")) return jsonResponse(otherProfile("u-b", "Bunty B"));
      if (path.endsWith("/members/u-a/employment") || path.endsWith("/members/u-b/employment"))
        return jsonResponse(employmentRow());
      return jsonResponse({});
    });
    const router = renderAt("/admin/company/employees/u-a");
    await screen.findByRole("heading", { level: 1, name: "Asha A" });
    const bMemberReads = () => sentRequests().filter((r) => r.url.endsWith("/members/u-b")).length;
    expect(bMemberReads()).toBe(0);
    // The two addresses carry the same (empty) search — only the person in
    // the pathname changed, and that alone must move the data.
    await router.navigate("/admin/company/employees/u-b");
    await screen.findByRole("heading", { level: 1, name: "Bunty B" });
    expect(bMemberReads()).toBe(1);
    // The contract stays two-sided: the same address again is a manual retry
    // and still re-runs the loader.
    await router.navigate("/admin/company/employees/u-b");
    await screen.findByRole("heading", { level: 1, name: "Bunty B" });
    expect(bMemberReads()).toBe(2);
  });
});

describe("Employee profile: deactivate / reinstate", () => {
  it("asks for confirmation, posts to the route's action, and reloads to the new status", async () => {
    renderAt("/admin/company/employees/u-a");
    await screen.findByText("Date of Birth");
    await waitFor(() => expect(screen.getByRole("button", { name: "Deactivate" })).toBeTruthy());
    fireEvent.click(screen.getByRole("button", { name: "Deactivate" }));
    await screen.findByRole("button", { name: "Confirm Deactivation" });
    // The confirm step is cancellable.
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("button", { name: "Confirm Deactivation" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Deactivate" }));
    await screen.findByRole("button", { name: "Confirm Deactivation" });
    fireEvent.click(screen.getByRole("button", { name: "Confirm Deactivation" }));

    await waitFor(() => {
      const patch = sentRequests().find(
        (r) => r.method === "PATCH" && r.url.endsWith("/members/u-a/active"),
      );
      expect(patch).toBeTruthy();
    });
    const patch = sentRequests().find(
      (r) => r.method === "PATCH" && r.url.endsWith("/members/u-a/active"),
    )!;
    // The wire body is the API contract ({ active }); the form's intent field
    // is consumed by the action, never forwarded.
    expect(patch.body).toMatchObject({ active: false });
    // The action revalidates the page: the member read re-runs and the
    // reloaded profile shows the parked status with an Activate Again action.
    await waitFor(() => screen.getByText("Deactivated"));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Activate Again" })).toBeTruthy(),
    );
  });

  it("never offers Deactivate on the signed-in owner's own profile", async () => {
    state.member = { userId: "u-owner", status: "active" };
    renderAt("/admin/company/employees/u-owner");
    await screen.findByRole("heading", { level: 1, name: "Asha V" });
    expect(screen.queryByRole("button", { name: "Deactivate" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Activate Again" })).toBeNull();
  });

  it("resets the confirmation after reactivation so Deactivate needs a fresh click", async () => {
    renderAt("/admin/company/employees/u-a");
    await screen.findByText("Date of Birth");
    fireEvent.click(screen.getByRole("button", { name: "Deactivate" }));
    fireEvent.click(await screen.findByRole("button", { name: "Confirm Deactivation" }));
    await screen.findByText("Deactivated");
    fireEvent.click(screen.getByRole("button", { name: "Activate Again" }));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Deactivate" })).toBeInTheDocument(),
    );
    expect(screen.queryByRole("button", { name: "Confirm Deactivation" })).toBeNull();
  });
});

describe("Employee profile: the Attendance tab", () => {
  it("shows the assigned office, the work timings and the honest punch empty state", async () => {
    renderAt("/admin/company/employees/u-a?tab=attendance");
    await screen.findByText("Jha home");
    expect(screen.getByText("H1/104B, Block H, Vikaspuri, Delhi, 110018, India")).toBeTruthy();
    expect(screen.getByText("200 metres around the office.")).toBeTruthy();
    expect(screen.getByText("Assigned From: 16 Jan 2026")).toBeTruthy();
    expect(screen.getByText("Late After")).toBeTruthy();
    expect(screen.getByText("15 minutes")).toBeTruthy();
    expect(
      screen.getByText("Attendance details will appear here once Asha V checks in at Jha home."),
    ).toBeTruthy();
  });

  it("lists real punch rows with their graded status when the month has punches", async () => {
    state.punches = [
      {
        workDate: "2026-10-25",
        checkinAt: "2026-10-25T00:32:00+05:30",
        checkinDistanceM: 4,
        checkoutAt: "2026-10-25T00:41:00+05:30",
        checkoutDistanceM: 58,
        officeId: "o-1",
        officeName: "Jha home",
        status: "absent",
        corrected: false,
      },
    ];
    renderAt("/admin/company/employees/u-a?tab=attendance&month=2026-10");
    await screen.findByText("25 Oct 2026");
    expect(screen.getByText("4 m")).toBeTruthy();
    expect(screen.getByText("Absent")).toBeTruthy();
  });

  it("flags a check-in past the rule's late cut-off, and only that one", async () => {
    state.punches = [
      {
        workDate: "2026-10-25",
        checkinAt: "2026-10-25T09:50:00+05:30",
        checkinDistanceM: 4,
        checkoutAt: "2026-10-25T18:40:00+05:30",
        checkoutDistanceM: 58,
        officeId: "o-1",
        officeName: "Jha home",
        status: "present",
        corrected: false,
      },
      {
        workDate: "2026-10-26",
        checkinAt: "2026-10-26T09:40:00+05:30",
        checkinDistanceM: 4,
        checkoutAt: "2026-10-26T18:40:00+05:30",
        checkoutDistanceM: 58,
        officeId: "o-1",
        officeName: "Jha home",
        status: "present",
        corrected: false,
      },
    ];
    renderAt("/admin/company/employees/u-a?tab=attendance&month=2026-10");
    await screen.findByText("25 Oct 2026");
    // 09:30 + 15 minutes = 09:45; a 09:50 check-in is 5 minutes late.
    expect(screen.getByText("Late 5 min")).toBeTruthy();
    expect(screen.getAllByText("Late 5 min").length).toBe(1);
    expect(screen.queryByText(/Late 0 min/)).toBeNull();
  });

  it("does not grade a punch taken at another office with this office's rule", async () => {
    state.punches = [
      {
        workDate: "2026-10-27",
        checkinAt: "2026-10-27T10:30:00+05:30",
        checkinDistanceM: 4,
        checkoutAt: "2026-10-27T18:40:00+05:30",
        checkoutDistanceM: 58,
        officeId: "o-2",
        officeName: "Second site",
        status: "present",
        corrected: false,
      },
    ];
    renderAt("/admin/company/employees/u-a?tab=attendance&month=2026-10");
    await screen.findByText("27 Oct 2026");
    // The assigned office's rules did not govern that day at that site, and
    // its rules are not in hand — so the row stays ungraded, never guessed.
    expect(screen.queryByText(/Late \d+ min/)).toBeNull();
  });

  it("grades each punch with the rule that covered its own day, not today's", async () => {
    state.punches = [
      {
        workDate: "2026-10-01",
        checkinAt: "2026-10-01T09:40:00+05:30",
        checkinDistanceM: 4,
        checkoutAt: "2026-10-01T18:40:00+05:30",
        checkoutDistanceM: 58,
        officeId: "o-1",
        officeName: "Jha home",
        status: "present",
        corrected: false,
      },
      {
        workDate: "2026-10-02",
        checkinAt: "2026-10-02T10:00:00+05:30",
        checkinDistanceM: 4,
        checkoutAt: "2026-10-02T18:40:00+05:30",
        checkoutDistanceM: 58,
        officeId: "o-1",
        officeName: "Jha home",
        status: "present",
        corrected: false,
      },
      {
        workDate: "2026-10-03",
        checkinAt: "2026-10-03T10:31:00+05:30",
        checkinDistanceM: 4,
        checkoutAt: "2026-10-03T18:40:00+05:30",
        checkoutDistanceM: 58,
        officeId: "o-1",
        officeName: "Jha home",
        status: "present",
        corrected: false,
      },
    ];
    installFetchMock();
    setRespond((url) => {
      const path = new URL(url, "http://localhost").pathname;
      if (path.endsWith("/attendance/offices/o-1"))
        return jsonResponse({
          id: "o-1",
          name: "Jha home",
          radiusM: 200,
          formattedAddress: "H1/104B, Block H, Vikaspuri, Delhi, 110018, India",
          rules: [
            {
              startTime: "09:00",
              endTime: "18:00",
              lateCutoffMinutes: 15,
              fullDayHours: 8,
              halfDayHours: 4,
              validFrom: "2026-01-01",
              validTo: "2026-10-02",
            },
            {
              startTime: "10:00",
              endTime: "19:00",
              lateCutoffMinutes: 30,
              fullDayHours: 8,
              halfDayHours: 4,
              validFrom: "2026-10-02",
              validTo: null,
            },
          ],
        });
      return route(url);
    });
    renderAt("/admin/company/employees/u-a?tab=attendance&month=2026-10");
    await screen.findByText("1 Oct 2026");
    // 1 Oct is graded by the old 09:00 + 15 rule; 2 Oct is on time under the
    // new 10:00 + 30 rule; 3 Oct is one minute late under it.
    expect(screen.getByText("Late 25 min")).toBeTruthy();
    expect(screen.getByText("Late 1 min")).toBeTruthy();
    expect(
      screen.getAllByText("Late 25 min").length + screen.getAllByText("Late 1 min").length,
    ).toBe(2);
  });

  it("says the person is not enrolled when the roster has no row for them", async () => {
    installFetchMock();
    state.member = { userId: "u-a", status: "active" };
    setRespond((url) => {
      const path = new URL(url, "http://localhost").pathname;
      if (path.endsWith("/users/me")) return jsonResponse(OWNER);
      if (path.endsWith("/members/u-a")) return jsonResponse(memberProfile());
      if (path.endsWith("/attendance/enrolments")) return jsonResponse([]);
      if (path.endsWith("/attendance/punches"))
        return jsonResponse({
          employeeId: "u-a",
          from: "2026-11-01",
          to: "2026-11-30",
          today: "2026-11-21",
          punches: [],
        });
      return jsonResponse({});
    });
    renderAt("/admin/company/employees/u-a?tab=attendance");
    await screen.findByText("Attendance is not set up for this employee yet.");
    expect(
      screen.getByText(
        "No work timings have been set because this employee is not enrolled for attendance.",
      ),
    ).toBeTruthy();
    expect(
      screen.getByText(
        "Attendance is not set up for Asha V yet, so there is no attendance history to show.",
      ),
    ).toBeTruthy();
  });

  it("treats an attendanceAccess:none roster row as not set up, not a failed read", async () => {
    installFetchMock();
    state.member = { userId: "u-a", status: "active" };
    setRespond((url) => {
      const path = new URL(url, "http://localhost").pathname;
      if (path.endsWith("/users/me")) return jsonResponse(OWNER);
      if (path.endsWith("/members/u-a")) return jsonResponse(memberProfile());
      if (path.endsWith("/attendance/enrolments"))
        return jsonResponse([
          {
            employeeId: "u-a",
            memberStatus: "active",
            attendanceEnabled: true,
            attendanceAccess: "none",
            attendanceStartDate: null,
            officeId: null,
            officeName: null,
          },
        ]);
      if (path.endsWith("/attendance/punches"))
        return jsonResponse({
          employeeId: "u-a",
          from: "2026-11-01",
          to: "2026-11-30",
          today: "2026-11-21",
          punches: [],
        });
      return jsonResponse({});
    });
    renderAt("/admin/company/employees/u-a?tab=attendance");
    await screen.findByText("Attendance is not set up for this employee yet.");
    expect(
      screen.getByText(
        "No work timings have been set because this employee is not enrolled for attendance.",
      ),
    ).toBeTruthy();
    expect(screen.queryByText("Assignment date not available.")).toBeNull();
    expect(screen.queryByText("We could not load the work timings.")).toBeNull();
    expect(sentRequests().some((r) => r.url.includes("/attendance/offices/"))).toBe(false);
  });

  it("does not call a failed enrolment read 'not enrolled'", async () => {
    setRespond((url) =>
      url.endsWith("/attendance/enrolments") ? jsonResponse({}, 500) : route(url),
    );
    renderAt("/admin/company/employees/u-a?tab=attendance");
    await screen.findByText("We could not load the office details.");
    expect(
      screen.queryByText(
        "No work timings have been set because this employee is not enrolled for attendance.",
      ),
    ).toBeNull();
    expect(screen.getByText("We could not load the work timings.")).toBeTruthy();
  });

  it("shows only the rule that covers today, never a retired or future-dated one", async () => {
    installFetchMock();
    state.member = { userId: "u-a", status: "active" };
    setRespond((url) => {
      const path = new URL(url, "http://localhost").pathname;
      if (path.endsWith("/users/me")) return jsonResponse(OWNER);
      if (path.endsWith("/members/u-a")) return jsonResponse(memberProfile());
      if (path.endsWith("/attendance/enrolments"))
        return jsonResponse([
          {
            employeeId: "u-a",
            memberStatus: "active",
            attendanceEnabled: true,
            attendanceAccess: "active",
            attendanceStartDate: "2026-01-16",
            officeId: "o-1",
            officeName: "Jha home",
          },
        ]);
      if (path.endsWith("/attendance/offices/o-1"))
        return jsonResponse({
          id: "o-1",
          name: "Jha home",
          radiusM: 200,
          formattedAddress: null,
          // Neither revision covers today: one retired in June, one starting
          // next year — neither may stand in for the present day's rules.
          rules: [
            {
              startTime: "06:00",
              endTime: "14:00",
              lateCutoffMinutes: 10,
              fullDayHours: 7,
              halfDayHours: 3,
              validFrom: "2025-01-01",
              validTo: "2026-06-30",
            },
            {
              startTime: "07:00",
              endTime: "15:00",
              lateCutoffMinutes: 10,
              fullDayHours: 7,
              halfDayHours: 3,
              validFrom: "2027-01-01",
              validTo: null,
            },
          ],
        });
      if (path.endsWith("/attendance/punches"))
        return jsonResponse({
          employeeId: "u-a",
          from: "2026-11-01",
          to: "2026-11-30",
          today: "2026-11-21",
          punches: [],
        });
      return jsonResponse({});
    });
    renderAt("/admin/company/employees/u-a?tab=attendance");
    await screen.findByText("Jha home");
    expect(screen.queryByText("06:00")).toBeNull();
    expect(screen.queryByText("07:00")).toBeNull();
    expect(screen.queryByText("14:00")).toBeNull();
    expect(screen.queryByText("15:00")).toBeNull();
  });

  it("aims the month nav at the months either side of the one on screen", async () => {
    renderAt("/admin/company/employees/u-a?tab=attendance&month=2026-10");
    await screen.findByText("Jha home");
    const nav = screen.getByRole("navigation", { name: "Month" });
    expect(within(nav).getByRole("link", { name: "Previous Month" }).getAttribute("href")).toBe(
      "/admin/company/employees/u-a?tab=attendance&month=2026-09",
    );
    expect(within(nav).getByRole("link", { name: "Next Month" }).getAttribute("href")).toBe(
      "/admin/company/employees/u-a?tab=attendance&month=2026-11",
    );
  });
});

describe("Employee profile: the Leave and Payroll tabs", () => {
  it("renders balance cards from the balances endpoint with their accrual captions", async () => {
    renderAt("/admin/company/employees/u-a?tab=leave");
    await screen.findByText("1 day added every month.");
    const card = screen.getByText("Earned Leave").closest("div");
    expect(card?.textContent).toContain("2 Days Available");
    expect(
      screen.getByText(
        (_, element) =>
          element?.tagName === "P" &&
          (element?.textContent ?? "").startsWith("No leave requests yet"),
      ),
    ).toBeTruthy();
    // A whole list never claims there is more behind it.
    expect(screen.queryByText(/not available here yet/)).toBeNull();
    // The requests list never fires without its own read.
    expect(sentRequests().some((r) => r.url.includes("/payroll/payslips"))).toBe(false);
  });

  it("reads a one-day balance as a day, not a days", async () => {
    setRespond((url) => {
      if (url.endsWith("/attendance/leave/u-a/balances"))
        return jsonResponse([
          {
            typeId: "lt-1",
            code: "earned",
            name: "Earned Leave",
            accrualMode: "monthly",
            accrualDays: 1,
            enabled: true,
            remaining: 1,
          },
        ]);
      return route(url);
    });
    renderAt("/admin/company/employees/u-a?tab=leave");
    await screen.findByText("1 day added every month.");
    const card = screen.getByText("Earned Leave").closest("div");
    expect(card?.textContent).toContain("1 Day Available");
    expect(card?.textContent).not.toContain("1 Days Available");
  });

  it("says when the requests list is only the newest page", async () => {
    setRespond((url) => {
      const parsed = new URL(url, "http://localhost");
      if (
        parsed.pathname.endsWith("/attendance/leave") &&
        parsed.searchParams.get("employeeId") !== null
      )
        return jsonResponse({
          data: [
            {
              id: "lr-1",
              startDate: "2026-11-02",
              endDate: "2026-11-04",
              part: "",
              reason: "Family function",
              status: "approved",
              workingDays: 3,
              totalDays: 3,
            },
          ],
          nextCursor: "c2",
          hasMore: true,
        });
      return route(url);
    });
    renderAt("/admin/company/employees/u-a?tab=leave");
    await screen.findByText("Family function");
    expect(
      screen.getByText(
        (_, element) =>
          element?.tagName === "P" &&
          (element?.textContent ?? "").startsWith(
            "Showing only the latest 1 leave request. Older requests are not available here yet.",
          ),
      ),
    ).toBeTruthy();
  });

  it("keeps Manage salary in the filled state, pointing at this employee's structure", async () => {
    installFetchMock();
    state.member = { userId: "u-a", status: "active" };
    setRespond((url) => {
      const path = new URL(url, "http://localhost").pathname;
      if (path.endsWith("/users/me")) return jsonResponse(OWNER);
      if (path.endsWith("/members/u-a")) return jsonResponse(memberProfile());
      if (path.endsWith("/members/u-a/salary-structures"))
        return jsonResponse([
          {
            effectiveFrom: "2026-09-01",
            lines: [{ componentId: "c-1", componentName: "Basic", amount: "60000.00" }],
            createdAt: "2026-09-01T00:00:00Z",
            updatedAt: "2026-09-01T00:00:00Z",
          },
        ]);
      if (path.endsWith("/payroll/payslips")) return jsonResponse([]);
      return jsonResponse({});
    });
    renderAt("/admin/company/employees/u-a?tab=payroll");
    await screen.findByText("Basic");
    expect(screen.getByText("Total Monthly Gross")).toBeTruthy();
    expect(screen.getAllByText("₹60,000.00").length).toBe(2);
    expect(screen.getByText("Annual: ₹7,20,000.00")).toBeTruthy();
    const manage = screen.getByText("Manage salary").closest("a");
    expect(manage?.getAttribute("href")).toContain("employee=u-a");
  });

  it("shows no total when one component's amount cannot be read", async () => {
    installFetchMock();
    state.member = { userId: "u-a", status: "active" };
    setRespond((url) => {
      const path = new URL(url, "http://localhost").pathname;
      if (path.endsWith("/users/me")) return jsonResponse(OWNER);
      if (path.endsWith("/members/u-a")) return jsonResponse(memberProfile());
      if (path.endsWith("/members/u-a/salary-structures"))
        return jsonResponse([
          {
            effectiveFrom: "2026-09-01",
            lines: [
              { componentId: "c-1", componentName: "Basic", amount: "60000.00" },
              // A formula line the structure can no longer evaluate: no
              // stored amount and no computed one.
              { componentId: "c-2", componentName: "HRA", amount: null },
            ],
            createdAt: "2026-09-01T00:00:00Z",
            updatedAt: "2026-09-01T00:00:00Z",
          },
        ]);
      if (path.endsWith("/payroll/payslips")) return jsonResponse([]);
      return jsonResponse({});
    });
    renderAt("/admin/company/employees/u-a?tab=payroll");
    await screen.findByText("HRA");
    // A partial sum would be a number the record never claimed.
    expect(screen.queryByText("Total Monthly Gross")).toBeNull();
    expect(screen.queryByText(/^Annual:/)).toBeNull();
    // The empty unit does not read "— per month".
    expect(screen.queryByText("— per month")).toBeNull();
  });

  it("prints a payslip's period as its month, never the wire's 2026-10", async () => {
    state.member = { userId: "u-a", status: "active" };
    setRespond((url) => {
      if (url.includes("/payroll/payslips"))
        return jsonResponse([
          {
            id: "ps-1",
            membershipId: "m-u-a",
            slipNumber: "SLIP-1",
            month: "2026-10",
            payableDays: 26,
            lopDays: 0,
            paidDays: 26,
            grossEarnings: 30000,
            netWages: 28000,
          },
          {
            id: "ps-2",
            membershipId: "m-someone-else",
            slipNumber: "SLIP-2",
            month: "2026-10",
            payableDays: 26,
            lopDays: 0,
            paidDays: 26,
            grossEarnings: 99999,
            netWages: 88888,
          },
        ]);
      return route(url);
    });
    renderAt("/admin/company/employees/u-a?tab=payroll");
    // The card reads the same period more than once (recent months).
    expect((await screen.findAllByText("October 2026")).length).toBeGreaterThan(0);
    expect(screen.queryByText("2026-10")).toBeNull();
    // This employee's slip shows; another member's in the same month does not.
    expect((await screen.findAllByText("SLIP-1")).length).toBeGreaterThan(0);
    expect(screen.queryByText("SLIP-2")).toBeNull();
  });

  it("explains the latest payslip day by day, and says when the table differs from the slip", async () => {
    state.member = { userId: "u-a", status: "active" };
    setRespond((url) => {
      if (url.includes("/payroll/payslips?month=2026-"))
        return jsonResponse(
          url.includes("month=2026-10")
            ? [
                {
                  id: "ps-1",
                  membershipId: "m-u-a",
                  slipNumber: "SLIP-1",
                  month: "2026-10",
                  payableDays: 3,
                  lopDays: 0,
                  paidDays: 3,
                  grossEarnings: 3000,
                  netWages: 3000,
                  dateOfJoining: "2026-10-02",
                  wagePeriodStart: "2026-10-01",
                  wagePeriodEnd: "2026-10-03",
                },
              ]
            : [],
        );
      if (url.includes("/attendance/day-statuses"))
        return jsonResponse({
          days: [
            { workDate: "2026-10-01", status: "absent", holidayName: null, leaveCredit: 0 },
            { workDate: "2026-10-02", status: "absent", holidayName: null, leaveCredit: 0 },
            {
              workDate: "2026-10-03",
              status: "holiday",
              holidayName: "Gandhi Jayanti",
              leaveCredit: 0,
            },
          ],
        });
      return route(url);
    });
    renderAt("/admin/company/employees/u-a?tab=payroll&month=2026-10");
    await screen.findByText("How October 2026 days were counted");
    expect(screen.getByRole("link", { name: "October 2026" }).getAttribute("href")).toContain(
      "tab=payroll&month=2026-10",
    );
    expect(screen.getByText("Before joining")).toBeTruthy();
    expect(screen.getByText("Absent, no check-in")).toBeTruthy();
    expect(screen.getByText("Holiday: Gandhi Jayanti")).toBeTruthy();
    // One absent day in the table, none deducted on the slip: the page says so.
    expect(screen.getByText(/shows 1 loss-of-pay/)).toBeTruthy();
  });

  it("reads the recent payslip months and keeps only this employee's rows", async () => {
    renderAt("/admin/company/employees/u-a?tab=payroll");
    await screen.findByText("No salary structure yet");
    expect(screen.getByText("Manage salary")).toBeTruthy();
    const payslipReads = sentRequests().filter((r) => r.url.includes("/payroll/payslips"));
    expect(payslipReads.length).toBe(3);
    expect(screen.getByText(/No payslips generated yet/)).toBeTruthy();
  });
});

describe("Employee profile: the page heading", () => {
  it("shows exactly one level-one heading, the page's own", async () => {
    renderAt("/admin/company/employees/u-a");
    await screen.findByText("Date of Birth");
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
  });
});

describe("Employee profile: the employment dialog", () => {
  it("opens from Edit Profile with a fresh employment read", async () => {
    renderAt("/admin/company/employees/u-a");
    await screen.findByText("Date of Birth");
    // The master tab's own employment read is already on the wire.
    const reads = () =>
      sentRequests().filter((r) => r.method === "GET" && r.url.includes("/members/u-a/employment"));
    const before = reads().length;
    fireEvent.click(screen.getByRole("button", { name: "Edit Profile" }));
    await screen.findByRole("heading", { name: "Employment details" });
    expect(
      (screen.getByRole("dialog", { name: "Employment details for Asha V" }) as HTMLDialogElement)
        .open,
    ).toBe(true);
    // A fresh read rides every open, never the page load's stale answer.
    await waitFor(() => expect(reads().length).toBe(before + 1));
  });

  it("opens on the section the profile's link points at", async () => {
    renderAt("/admin/company/employees/u-a");
    await screen.findByText("Date of Birth");
    // The setup banner names its first missing statutory field — DOB here —
    // and the rail opens where that field lives, not on Job.
    fireEvent.click(screen.getByRole("button", { name: "Complete Employee Details" }));
    await screen.findByRole("tab", { name: /^Personal/ });
    const dialog = screen.getByRole("dialog");
    expect(
      within(dialog)
        .getByRole("tab", { name: /^Personal/ })
        .getAttribute("aria-selected"),
    ).toBe("true");
    expect(within(dialog).getByLabelText("Date of birth")).toBeTruthy();
  });

  it("opens Govt IDs from the PAN row's Add link", async () => {
    renderAt("/admin/company/employees/u-a");
    await screen.findByText("Date of Birth");
    const panRow = screen.getByText("PAN Number").closest("div")!;
    fireEvent.click(within(panRow).getByRole("button", { name: "+ Add" }));
    await screen.findByRole("tab", { name: /^Govt IDs/ });
    const dialog = screen.getByRole("dialog");
    expect(
      within(dialog)
        .getByRole("tab", { name: /^Govt IDs/ })
        .getAttribute("aria-selected"),
    ).toBe("true");
    expect(within(dialog).getByLabelText("PAN")).toBeTruthy();
  });
});

describe("Employee profile: the salary history", () => {
  const revision = (effectiveFrom: string, amount: string) => ({
    effectiveFrom,
    lines: [
      {
        componentId: "c-1",
        componentName: "Basic",
        amount,
        computedAmount: amount,
      },
    ],
    createdAt: `${effectiveFrom}T00:00:00Z`,
    updatedAt: `${effectiveFrom}T00:00:00Z`,
  });

  function respondWith(revisions: Array<ReturnType<typeof revision>>): void {
    setRespond((url) => {
      if (url.includes(`/members/${state.member.userId}/salary-structures`))
        return jsonResponse(revisions);
      return route(url);
    });
  }

  it("shows the salary in force and lists a scheduled raise in the history", async () => {
    const inForce = istFirstOfMonth(-2);
    const next = istFirstOfMonth(1);
    respondWith([revision(inForce, "10000.00"), revision(next, "20000.00")]);
    renderAt("/admin/company/employees/u-a?tab=payroll");

    await screen.findByText("Salary history");
    // The salary being paid now, not the raise dated ahead.
    expect(screen.getByText(`Effective from ${fmtDay(inForce)}`)).toBeTruthy();
    // Both revisions are listed, each with its own state.
    expect(screen.getByText("Current")).toBeTruthy();
    expect(screen.getByText("Scheduled")).toBeTruthy();
    expect(screen.getAllByText("₹20,000.00").length).toBeGreaterThan(0);
    expect(screen.getByText("+₹10,000.00 (+100%)")).toBeTruthy();
  });

  it("marks an older revision Past and keeps the current one current", async () => {
    respondWith([
      revision(istFirstOfMonth(-6), "8000.00"),
      revision(istFirstOfMonth(-1), "10000.00"),
    ]);
    renderAt("/admin/company/employees/u-a?tab=payroll");

    await screen.findByText("Salary history");
    expect(screen.getByText("Past")).toBeTruthy();
    expect(screen.getByText("Current")).toBeTruthy();
    expect(screen.getByText("+₹2,000.00 (+25%)")).toBeTruthy();
  });

  it("does not call a raise dated inside this month the salary in force", async () => {
    const midThisMonth = `${istFirstOfMonth().slice(0, 8)}15`;
    respondWith([revision(midThisMonth, "20000.00")]);
    renderAt("/admin/company/employees/u-a?tab=payroll");

    // The run first pays it next month, so it is not the salary today.
    expect(await screen.findByText(/No salary is in force yet/)).toBeTruthy();
    expect(screen.getByText(`Starts on ${fmtDay(midThisMonth)}`)).toBeTruthy();
    expect(screen.queryByText(/Effective from/)).toBeNull();
  });

  it("shows the first salary that will be paid, not the farthest one out", async () => {
    const first = istFirstOfMonth(1);
    const later = istFirstOfMonth(3);
    respondWith([revision(first, "20000.00"), revision(later, "30000.00")]);
    renderAt("/admin/company/employees/u-a?tab=payroll");

    expect(await screen.findByText(/No salary is in force yet/)).toBeTruthy();
    expect(screen.getByText(`Starts on ${fmtDay(first)}`)).toBeTruthy();
    expect(screen.getByText(/This salary starts on/)).toBeTruthy();
    expect(screen.getAllByText("₹20,000.00").length).toBeGreaterThan(0);
  });

  it("does not present a future first salary as pay", async () => {
    const next = istFirstOfMonth(1);
    respondWith([revision(next, "20000.00")]);
    renderAt("/admin/company/employees/u-a?tab=payroll");

    expect(await screen.findByText(/No salary is in force yet/)).toBeTruthy();
    expect(screen.getByText(`Starts on ${fmtDay(next)}`)).toBeTruthy();
    // One revision explains itself; a history of one row would repeat the card.
    expect(screen.queryByText("Salary history")).toBeNull();
  });
});

describe("Employee profile: the role badge", () => {
  it("reads Owner only for the real owner, Admin for a second admin", async () => {
    state.member = { userId: "u-a", status: "active", role: "company_admin", isOwner: true };
    renderAt("/admin/company/employees/u-a");
    await screen.findByText("Date of Birth");
    expect(screen.getByText("Owner")).toBeTruthy();

    cleanup();
    state.member = { userId: "u-a", status: "active", role: "company_admin", isOwner: false };
    renderAt("/admin/company/employees/u-a");
    await screen.findByText("Date of Birth");
    expect(screen.getByText("Admin")).toBeTruthy();
    expect(screen.queryByText("Owner")).toBeNull();
  });

  it("shows the approval badge and Assign Job only for an eligible employee", async () => {
    state.member = {
      userId: "u-a",
      status: "active",
      role: "employee",
      canCreateJobs: true,
      jobApprovalRequired: true,
    };
    renderAt("/admin/company/employees/u-a");
    await screen.findByText("Date of Birth");
    expect(screen.getByText("Can Create Jobs")).toBeTruthy();
    expect(screen.getByText("Needs Approval for Jobs")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Assign Job" })).toHaveAttribute(
      "href",
      "/admin/company/jobs/new?technician=u-a",
    );
  });

  it.each([
    [
      "an active viewer with the company create-jobs module on",
      {
        userId: "u-a",
        status: "active",
        role: "viewer",
        canCreateJobs: true,
        jobApprovalRequired: true,
      },
    ],
    [
      "the owner with the company create-jobs module on",
      {
        userId: "u-a",
        status: "active",
        role: "company_admin",
        isOwner: true,
        canCreateJobs: true,
        jobApprovalRequired: true,
      },
    ],
    [
      "an invited employee with stored job settings",
      {
        userId: "u-a",
        status: "invited",
        role: "employee",
        canCreateJobs: true,
        jobApprovalRequired: true,
      },
    ],
    [
      "a deactivated employee with stored job settings",
      {
        userId: "u-a",
        status: "deactivated",
        role: "employee",
        canCreateJobs: true,
        jobApprovalRequired: true,
      },
    ],
  ])("hides job badges and Assign Job for %s", async (_label, member) => {
    state.member = member;
    renderAt("/admin/company/employees/u-a");
    await screen.findByText("Date of Birth");
    expect(screen.queryByText("Can Create Jobs")).toBeNull();
    expect(screen.queryByText("Needs Approval for Jobs")).toBeNull();
    expect(screen.queryByRole("link", { name: "Assign Job" })).toBeNull();
  });
});
