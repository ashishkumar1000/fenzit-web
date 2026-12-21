import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { adminAttendanceLoader, adminCustomersLoader, adminJobsLoader } from "./adminBrowseLoaders";
import { istShifted, istToday } from "./format";
import { clearSession, SESSION_KEY, writeSession } from "../../services/session";
import {
  clearApiBase,
  installFetchMock,
  jsonResponse,
  restoreFetchMock,
  sentRequests,
  setRespond,
  useApiBase,
} from "../../testing/fetchMock";

// The tabbed jobs page's loader: the URL's `?tab=` (and the queue's and the
// report's own params) decide which slice of the backend is asked for — a tab
// change is navigation, so a tab the user never opened never costs a request.
// These tests are the wire contract of that rule: which endpoints each
// address may call, which it must never call for a member, and how a dead
// slice degrades without failing the page.

beforeAll(() => {
  useApiBase();
});

afterAll(() => {
  clearApiBase();
});

let meRole: "owner" | "member" = "owner";

beforeEach(() => {
  meRole = "owner";
  installFetchMock();
  setRespond(respondDefault);
});

afterEach(() => {
  restoreFetchMock();
  clearSession();
  window.localStorage.clear();
});

function page(data: unknown[], hasMore = false): Response {
  return jsonResponse({ data, nextCursor: hasMore ? "c-next" : null, hasMore });
}

function ownerReport(): Response {
  // The light report (2026-11-28 slimming): the jobs loader reads only the
  // pipeline's pending count, so the fake answers the light shape.
  return jsonResponse({
    range: { from: istShifted(-29), to: istToday() },
    headline: {
      employeeCreated: 6,
      employeeApproved: 3,
      employeeAutoApproved: 1,
      ownerCreated: 2,
    },
    pipeline: { pending: 3 },
  });
}

function memberRow(): Record<string, unknown> {
  return {
    userId: "u-1",
    name: "Priya Nair",
    countryCode: "+91",
    phoneNumber: "9876543210",
    employeeCode: "E-12",
    role: "employee",
    status: "active",
    createdAt: "2026-01-01T00:00:00Z",
  };
}

function respondDefault(url: string): Response {
  if (url.endsWith("/users/me")) {
    return jsonResponse(
      meRole === "owner"
        ? { id: "u-own", role: "company_admin", name: "Beta Yela", platformAdmin: false }
        : {
            id: "u-emp",
            role: "employee",
            name: "Priya Nair",
            platformAdmin: false,
            canCreateJobs: true,
            jobApprovalRequired: true,
          },
    );
  }
  if (url.includes("/job-reports/owner")) return ownerReport();
  if (url.includes("/job-reports/employee")) {
    return jsonResponse({ range: { from: "2026-10-16", to: "2026-11-14" } });
  }
  if (url.includes("/approval-queue/mine")) return page([]);
  // The owner's queue — anything on /approval-queue that is not /mine.
  if (url.includes("/approval-queue"))
    return jsonResponse({ data: [], nextCursor: null, hasMore: false });
  if (url.includes("/jobs/page")) {
    return jsonResponse({
      data: [{ id: "j-1", jobNumber: "JB-1", status: "completed", scheduledStart: null }],
      total: 1,
      page: 1,
      pageSize: 10,
      pages: 1,
      stats: {
        total: 1,
        scheduled: 0,
        inProgress: 0,
        pendingApproval: 0,
        completed: 1,
        cancelled: 0,
        rejected: 0,
        completed30d: 1,
      },
    });
  }
  if (url.endsWith("/skills")) return jsonResponse({ skills: [{ id: "s-1", name: "AC Service" }] });
  if (url.includes("/jobs?scope="))
    return page([{ id: "j-1", jobNumber: "JB-1", status: "completed", scheduledStart: null }]);
  if (url.includes("/members")) return jsonResponse([memberRow()]);
  if (url.includes("/notifications")) return jsonResponse({ data: [] });
  if (url.includes("/api/v1/reports")) return page([]);
  if (url.includes("/attendance/monthly")) {
    return jsonResponse({ from: "2026-11-01", to: "2026-11-14", employees: [] });
  }
  if (url.includes("/attendance/offices")) {
    return jsonResponse([
      { id: "o-1", name: "Andheri", archivedAt: null },
      { id: "o-2", name: "Old Branch", archivedAt: "2026-01-01T00:00:00Z" },
    ]);
  }
  if (url.includes("/attendance/enrolments")) {
    return jsonResponse([
      {
        employeeId: "u-1",
        employeeName: "Priya Nair",
        employeeCode: "EMP-1",
        phone: "+919876543210",
        attendanceStartDate: "2026-01-01",
        memberStatus: "active",
        attendanceEnabled: true,
        attendanceAccess: "active",
        officeId: "o-1",
        officeName: "Andheri",
      },
      {
        employeeId: "u-2",
        employeeName: "Not Enrolled",
        attendanceStartDate: null,
        memberStatus: "active",
        attendanceEnabled: false,
        attendanceAccess: "none",
        officeId: null,
        officeName: null,
      },
    ]);
  }
  if (url.includes("/country-codes")) {
    return jsonResponse([{ dialCode: "+91", countryName: "India", iso2: "IN" }]);
  }
  if (url.includes("/customers/page")) {
    return jsonResponse({
      data: [],
      total: 0,
      page: 1,
      pageSize: 10,
      pages: 1,
      stats: { total: 0, new: 0, single: 0, repeat: 0 },
    });
  }
  throw new TypeError(`offline in tests: ${url}`);
}

type JobsArgs = Parameters<typeof adminJobsLoader>[0];
type AttendanceArgs = Parameters<typeof adminAttendanceLoader>[0];
type CustomersArgs = Parameters<typeof adminCustomersLoader>[0];

function jobsArgs(path: string): JobsArgs {
  return {
    request: new Request(`https://console.test${path}`),
    params: {},
  } as unknown as JobsArgs;
}

function attendanceArgs(path: string): AttendanceArgs {
  return jobsArgs(path) as unknown as AttendanceArgs;
}

function customersArgs(path: string): CustomersArgs {
  return jobsArgs(path) as unknown as CustomersArgs;
}

function callsTo(fragment: string): number {
  return sentRequests().filter((r) => r.url.includes(fragment)).length;
}

function ownerQueueCalls(): number {
  // /approval-queue/mine is the member's own pending list, not the queue.
  return sentRequests().filter((r) => r.url.includes("/approval-queue") && !r.url.includes("/mine"))
    .length;
}

/** A loader that refuses must throw react-router's redirect Response. */
async function expectRedirect(loader: Promise<unknown>, to: string): Promise<void> {
  let thrown: unknown = null;
  try {
    await loader;
  } catch (error) {
    thrown = error;
  }
  expect(thrown).toBeInstanceOf(Response);
  expect((thrown as Response).headers.get("Location")).toBe(to);
}

describe("adminJobsLoader: the address decides the owner's tab", () => {
  it("the bare jobs address fetches the paged list, the skill catalog and the pipeline badge", async () => {
    writeSession({ token: "tok-1", name: "Beta" });
    const data = (await adminJobsLoader(jobsArgs("/admin/company/jobs"))) as Extract<
      Awaited<ReturnType<typeof adminJobsLoader>>,
      { state: "ok" }
    >;
    expect(data.tab).toBe("jobs");
    expect(data.role).toBe("owner");
    expect(callsTo("/jobs/page")).toBe(1);
    expect(callsTo("/skills")).toBe(1);
    // The badge data rides every owner tab, so the Approval tab shows its
    // waiting count without being opened.
    expect(callsTo("/job-reports/owner")).toBe(1);
    if (data.tab === "jobs" && data.role === "owner") {
      expect(data.pipeline.ok).toBe(true);
      expect(data.pipeline.ok && data.pipeline.data.pending).toBe(3);
      expect(data.result.total).toBe(1);
      expect(data.filters.status).toBe("");
      expect(data.skills.ok).toBe(true);
    }
  });

  it("the approval tab fetches the queue and the badge, never the jobs list", async () => {
    writeSession({ token: "tok-1", name: "Beta" });
    const data = (await adminJobsLoader(jobsArgs("/admin/company/jobs?tab=approval"))) as Extract<
      Awaited<ReturnType<typeof adminJobsLoader>>,
      { state: "ok" }
    >;
    expect(data.tab).toBe("approval");
    expect(callsTo("/jobs?scope=")).toBe(0);
    expect(ownerQueueCalls()).toBe(1);
    expect(callsTo("/job-reports/owner")).toBe(1);
  });

  it("the report tab fetches history, roster and pipeline, never the jobs list", async () => {
    writeSession({ token: "tok-1", name: "Beta" });
    const data = (await adminJobsLoader(jobsArgs("/admin/company/jobs?tab=report"))) as Extract<
      Awaited<ReturnType<typeof adminJobsLoader>>,
      { state: "ok" }
    >;
    expect(data.tab).toBe("report");
    expect(callsTo("/jobs?scope=")).toBe(0);
    expect(callsTo("/reports?reportType=technician_job_activity")).toBe(1);
    expect(callsTo("/members")).toBe(1);
    expect(callsTo("/job-reports/owner")).toBe(1);
  });

  it("the job report roster offers only active employees the backend accepts", async () => {
    writeSession({ token: "tok-1", name: "Beta" });
    setRespond((url) => {
      if (url.includes("/members")) {
        return jsonResponse([
          memberRow(),
          { ...memberRow(), userId: "u-admin", role: "company_admin", name: "Admin Person" },
          { ...memberRow(), userId: "u-off", status: "deactivated", name: "Off Person" },
        ]);
      }
      return respondDefault(url);
    });
    const data = (await adminJobsLoader(jobsArgs("/admin/company/jobs?tab=report"))) as Extract<
      Awaited<ReturnType<typeof adminJobsLoader>>,
      { state: "ok"; tab: "report"; role: "owner" }
    >;
    expect(data.employees.ok && data.employees.data.map((p) => p.id)).toEqual(["u-1"]);
  });

  it("the activity tab fetches the feed and the badge, never the jobs list", async () => {
    writeSession({ token: "tok-1", name: "Beta" });
    const data = (await adminJobsLoader(jobsArgs("/admin/company/jobs?tab=activity"))) as Extract<
      Awaited<ReturnType<typeof adminJobsLoader>>,
      { state: "ok" }
    >;
    expect(data.tab).toBe("activity");
    expect(callsTo("/jobs?scope=")).toBe(0);
    expect(callsTo("/notifications")).toBe(1);
    expect(callsTo("/job-reports/owner")).toBe(1);
  });

  it("an old queue deep link (?cursor=) lands on the approval tab", async () => {
    writeSession({ token: "tok-1", name: "Beta" });
    const data = (await adminJobsLoader(jobsArgs("/admin/company/jobs?cursor=c-9"))) as Extract<
      Awaited<ReturnType<typeof adminJobsLoader>>,
      { state: "ok" }
    >;
    expect(data.tab).toBe("approval");
    const queueCall = sentRequests().find((r) => r.url.includes("/approval-queue"));
    expect(new URL(queueCall?.url ?? "").searchParams.get("cursor")).toBe("c-9");
  });

  it("a hand-typed unknown tab falls back to the jobs tab, not a crash", async () => {
    writeSession({ token: "tok-1", name: "Beta" });
    const data = (await adminJobsLoader(jobsArgs("/admin/company/jobs?tab=nonsense"))) as Extract<
      Awaited<ReturnType<typeof adminJobsLoader>>,
      { state: "ok" }
    >;
    expect(data.tab).toBe("jobs");
    expect(callsTo("/jobs/page")).toBe(1);
  });

  it("a hand-typed status outside the whitelist is read as All", async () => {
    writeSession({ token: "tok-1", name: "Beta" });
    const data = (await adminJobsLoader(
      jobsArgs("/admin/company/jobs?tab=jobs&status=banana"),
    )) as Extract<Awaited<ReturnType<typeof adminJobsLoader>>, { state: "ok" }>;
    expect(data.tab).toBe("jobs");
    if (data.tab === "jobs" && data.role === "owner") expect(data.filters.status).toBe("");
    // All means the request carries no status param at all.
    const paged = sentRequests().filter((r) => r.url.includes("/jobs/page"));
    expect(new URL(paged[0]?.url ?? "").searchParams.get("status")).toBe(null);
  });

  it("a real status filter rides the paged call, not the four-scope merge", async () => {
    writeSession({ token: "tok-1", name: "Beta" });
    const data = (await adminJobsLoader(
      jobsArgs("/admin/company/jobs?tab=jobs&status=scheduled"),
    )) as Extract<Awaited<ReturnType<typeof adminJobsLoader>>, { state: "ok" }>;
    expect(data.tab).toBe("jobs");
    if (data.tab === "jobs" && data.role === "owner") expect(data.filters.status).toBe("scheduled");
    expect(callsTo("/jobs?scope=")).toBe(0);
    const paged = sentRequests().filter((r) => r.url.includes("/jobs/page"));
    expect(paged.length).toBe(1);
    const query = new URL(paged[0]?.url ?? "").searchParams;
    expect(query.get("status")).toBe("scheduled");
  });

  it("search, skill, priority, sort and paging ride the paged call", async () => {
    writeSession({ token: "tok-1", name: "Beta" });
    await adminJobsLoader(
      jobsArgs(
        "/admin/company/jobs?tab=jobs&q=leak&skill=s-1&priority=urgent&sort=soonest&page=2&pageSize=25",
      ),
    );
    const paged = sentRequests().filter((r) => r.url.includes("/jobs/page"));
    expect(paged.length).toBe(1);
    const query = new URL(paged[0]?.url ?? "").searchParams;
    expect(query.get("search")).toBe("leak");
    expect(query.get("skillId")).toBe("s-1");
    expect(query.get("priority")).toBe("urgent");
    expect(query.get("sort")).toBe("soonest");
    expect(query.get("page")).toBe("2");
    expect(query.get("pageSize")).toBe("25");
  });

  it("a hand-typed astronomic page clamps to the backend's ceiling", async () => {
    writeSession({ token: "tok-1", name: "Beta" });
    await adminJobsLoader(jobsArgs("/admin/company/jobs?tab=jobs&page=1e21"));
    const paged = sentRequests().filter((r) => r.url.includes("/jobs/page"));
    expect(new URL(paged[0]?.url ?? "").searchParams.get("page")).toBe("10000");
  });
});

describe("adminJobsLoader: the address decides the member's tab", () => {
  it("a member asking for the approval tab gets the jobs tab, and no owner endpoint is called", async () => {
    meRole = "member";
    writeSession({ token: "tok-1", name: "Priya" });
    const data = (await adminJobsLoader(jobsArgs("/admin/company/jobs?tab=approval"))) as Extract<
      Awaited<ReturnType<typeof adminJobsLoader>>,
      { state: "ok" }
    >;
    expect(data.role).toBe("member");
    expect(data.tab).toBe("jobs");
    // The owner's queue and the owner's report are owner-gated endpoints —
    // the fallback must not fire either, not even optimistically.
    expect(ownerQueueCalls()).toBe(0);
    expect(callsTo("/job-reports/owner")).toBe(0);
    expect(callsTo("/approval-queue/mine")).toBe(1);
  });

  it("the member's bare jobs address never touches the owner's report", async () => {
    meRole = "member";
    writeSession({ token: "tok-1", name: "Priya" });
    const data = (await adminJobsLoader(jobsArgs("/admin/company/jobs"))) as Extract<
      Awaited<ReturnType<typeof adminJobsLoader>>,
      { state: "ok" }
    >;
    expect(data.tab).toBe("jobs");
    expect(callsTo("/job-reports/owner")).toBe(0);
  });

  it("an old report deep link (?range=7) lands on the report tab with the 7-day window", async () => {
    meRole = "member";
    writeSession({ token: "tok-1", name: "Priya" });
    const data = (await adminJobsLoader(jobsArgs("/admin/company/jobs?range=7"))) as Extract<
      Awaited<ReturnType<typeof adminJobsLoader>>,
      { state: "ok" }
    >;
    expect(data.tab).toBe("report");
    const reportCall = sentRequests().find((r) => r.url.includes("/job-reports/employee"));
    const query = new URL(reportCall?.url ?? "").searchParams;
    expect(query.get("from")).toBe(istShifted(-6));
    expect(query.get("to")).toBe(istToday());
  });

  it("an old rejected deep link (?rejectedCursor=) lands on the rejected tab", async () => {
    meRole = "member";
    writeSession({ token: "tok-1", name: "Priya" });
    const data = (await adminJobsLoader(
      jobsArgs("/admin/company/jobs?rejectedCursor=c-next"),
    )) as Extract<Awaited<ReturnType<typeof adminJobsLoader>>, { state: "ok" }>;
    expect(data.tab).toBe("rejected");
    const rejectedCall = sentRequests().find((r) => r.url.includes("status=rejected"));
    expect(new URL(rejectedCall?.url ?? "").searchParams.get("cursor")).toBe("c-next");
  });

  it("the member's activity tab fetches only the feed — no owner report to trip a 403", async () => {
    meRole = "member";
    writeSession({ token: "tok-1", name: "Priya" });
    const data = (await adminJobsLoader(jobsArgs("/admin/company/jobs?tab=activity"))) as Extract<
      Awaited<ReturnType<typeof adminJobsLoader>>,
      { state: "ok" }
    >;
    expect(data.tab).toBe("activity");
    expect(callsTo("/notifications")).toBe(1);
    expect(callsTo("/job-reports/owner")).toBe(0);
    expect(callsTo("/jobs?scope=")).toBe(0);
  });

  it("the report tab ignores a jobs-table status param", async () => {
    meRole = "member";
    writeSession({ token: "tok-1", name: "Priya" });
    const data = (await adminJobsLoader(
      jobsArgs("/admin/company/jobs?tab=report&status=scheduled"),
    )) as Extract<Awaited<ReturnType<typeof adminJobsLoader>>, { state: "ok" }>;
    expect(data.tab).toBe("report");
    expect(callsTo("/jobs?scope=")).toBe(0);
  });
});

describe("adminJobsLoader: degradation, not blank screens", () => {
  it("a dead skill catalog degrades to an empty dropdown, never a failed page", async () => {
    writeSession({ token: "tok-1", name: "Beta" });
    setRespond((url) => (url.endsWith("/skills") ? jsonResponse({}, 500) : respondDefault(url)));
    const data = (await adminJobsLoader(jobsArgs("/admin/company/jobs"))) as Extract<
      Awaited<ReturnType<typeof adminJobsLoader>>,
      { state: "ok" }
    >;
    expect(data.state).toBe("ok");
    if (data.tab === "jobs" && data.role === "owner") {
      expect(data.skills.ok).toBe(false);
      // The list itself is untouched — the outage dims one dropdown.
      expect(data.result.total).toBe(1);
    }
  });

  it("a dead pipeline leaves the approval tab working, minus its badge", async () => {
    writeSession({ token: "tok-1", name: "Beta" });
    setRespond((url) =>
      url.includes("/job-reports/owner") ? jsonResponse({}, 500) : respondDefault(url),
    );
    const data = (await adminJobsLoader(jobsArgs("/admin/company/jobs?tab=approval"))) as Extract<
      Awaited<ReturnType<typeof adminJobsLoader>>,
      { state: "ok" }
    >;
    expect(data.state).toBe("ok");
    expect(data.tab).toBe("approval");
    if (data.tab === "approval") {
      expect(data.queue.ok).toBe(true);
      expect(data.pipeline.ok).toBe(false);
    }
  });

  it("a dead queue degrades to its own retry, still on the approval tab", async () => {
    writeSession({ token: "tok-1", name: "Beta" });
    setRespond((url) =>
      url.includes("/approval-queue") ? jsonResponse({}, 500) : respondDefault(url),
    );
    const data = (await adminJobsLoader(jobsArgs("/admin/company/jobs?tab=approval"))) as Extract<
      Awaited<ReturnType<typeof adminJobsLoader>>,
      { state: "ok" }
    >;
    expect(data.state).toBe("ok");
    if (data.tab === "approval") {
      // Two levels of settle: the outer slice is the queue's whole state
      // (filters, roster and all), the inner one is the queue page itself.
      const queue = data.queue;
      expect(queue.ok).toBe(true);
      if (queue.ok) expect(queue.data.queue.ok).toBe(false);
    }
  });

  it("a dead jobs list fails the page loudly, but the tab strip survives", async () => {
    writeSession({ token: "tok-1", name: "Beta" });
    setRespond((url) => (url.includes("/jobs/page") ? jsonResponse({}, 500) : respondDefault(url)));
    const data = await adminJobsLoader(jobsArgs("/admin/company/jobs"));
    expect(data.state).toBe("failed");
    if (data.state === "failed") {
      expect(data.role).toBe("owner");
      expect(data.tab).toBe("jobs");
    }
  });

  it("a member's dead jobs list carries the member's role, not the owner's tabs", async () => {
    meRole = "member";
    writeSession({ token: "tok-1", name: "Priya" });
    setRespond((url) =>
      url.includes("/jobs?scope=") ? jsonResponse({}, 500) : respondDefault(url),
    );
    const data = await adminJobsLoader(jobsArgs("/admin/company/jobs"));
    expect(data.state).toBe("failed");
    if (data.state === "failed") {
      expect(data.role).toBe("member");
      expect(data.tab).toBe("jobs");
    }
  });

  it("an expired sign-in on the queue tab signs out too — the dead slice is not a retry loop", async () => {
    writeSession({ token: "tok-1", name: "Beta" });
    setRespond((url) =>
      url.includes("/approval-queue") ? jsonResponse({}, 401) : respondDefault(url),
    );
    await expectRedirect(adminJobsLoader(jobsArgs("/admin/company/jobs?tab=approval")), "/login");
    expect(window.localStorage.getItem(SESSION_KEY)).toBeNull();
  });

  it("no saved sign-in sends the visitor to login", async () => {
    await expectRedirect(adminJobsLoader(jobsArgs("/admin/company/jobs")), "/login");
  });

  it("an expired sign-in (401) clears the session and sends the visitor to login", async () => {
    writeSession({ token: "tok-1", name: "Beta" });
    setRespond((url) => (url.endsWith("/users/me") ? jsonResponse({}, 401) : respondDefault(url)));
    await expectRedirect(adminJobsLoader(jobsArgs("/admin/company/jobs")), "/login");
    expect(window.localStorage.getItem(SESSION_KEY)).toBeNull();
  });
});

describe("adminCustomersLoader: two tabs, and a failure keeps its tab", () => {
  it("the bare address reads the list tab; the import tab asks for no customer page", async () => {
    writeSession({ token: "tok-1", name: "Beta" });
    const list = await adminCustomersLoader(customersArgs("/admin/company/customers"));
    expect(list.state).toBe("ok");
    expect(list.state === "ok" && list.tab).toBe("customers");
    expect(callsTo("/customers/page")).toBe(1);

    const before = callsTo("/customers/page");
    const importing = await adminCustomersLoader(
      customersArgs("/admin/company/customers?tab=import"),
    );
    expect(importing.state).toBe("ok");
    expect(importing.state === "ok" && importing.tab).toBe("import");
    // The import tab's own data only: the list is not asked for on this visit.
    expect(callsTo("/customers/page")).toBe(before);
  });

  it("a hand-typed unknown tab falls back to the list tab", async () => {
    writeSession({ token: "tok-1", name: "Beta" });
    const data = await adminCustomersLoader(customersArgs("/admin/company/customers?tab=jobs"));
    expect(data.state === "ok" && data.tab).toBe("customers");
    expect(callsTo("/customers/page")).toBe(1);
  });

  it("a dead profile on the import tab fails that tab, not the list's", async () => {
    writeSession({ token: "tok-1", name: "Beta" });
    setRespond((url) => (url.endsWith("/users/me") ? jsonResponse({}, 500) : respondDefault(url)));
    const data = await adminCustomersLoader(customersArgs("/admin/company/customers?tab=import"));
    expect(data).toEqual({ state: "failed", tab: "import" });
  });

  it("the same failure on the bare address keeps the list tab", async () => {
    writeSession({ token: "tok-1", name: "Beta" });
    setRespond((url) => (url.endsWith("/users/me") ? jsonResponse({}, 500) : respondDefault(url)));
    const data = await adminCustomersLoader(customersArgs("/admin/company/customers"));
    expect(data).toEqual({ state: "failed", tab: "customers" });
  });

  it("an expired sign-in clears the session and sends the visitor to login", async () => {
    writeSession({ token: "tok-1", name: "Beta" });
    setRespond((url) => (url.endsWith("/users/me") ? jsonResponse({}, 401) : respondDefault(url)));
    await expectRedirect(adminCustomersLoader(customersArgs("/admin/company/customers")), "/login");
    expect(window.localStorage.getItem(SESSION_KEY)).toBeNull();
  });
});

describe("adminAttendanceLoader: two tabs, each fetching only its own data", () => {
  it("the bare address loads the running month's table", async () => {
    writeSession({ token: "tok-1", name: "Beta" });
    const data = (await adminAttendanceLoader(
      attendanceArgs("/admin/company/attendance"),
    )) as Extract<Awaited<ReturnType<typeof adminAttendanceLoader>>, { state: "ok" }>;
    expect(data.tab).toBe("month");
    const monthlyCall = sentRequests().find((r) => r.url.includes("/attendance/monthly"));
    const query = new URL(monthlyCall?.url ?? "").searchParams;
    expect(query.get("from")).toBe(`${istToday().slice(0, 7)}-01`);
    expect(query.get("to")).toBe(istToday());
    // The server-owned range wins over the client's guess.
    expect(data.tab === "month" && data.from).toBe("2026-11-01");
  });

  it("the report tab loads the report history, never the month table", async () => {
    writeSession({ token: "tok-1", name: "Beta" });
    const data = (await adminAttendanceLoader(
      attendanceArgs("/admin/company/attendance?tab=report"),
    )) as Extract<Awaited<ReturnType<typeof adminAttendanceLoader>>, { state: "ok" }>;
    expect(data.tab).toBe("report");
    expect(callsTo("/attendance/monthly")).toBe(0);
    expect(callsTo("/reports?reportType=attendance_report")).toBe(1);
    expect(callsTo("/attendance/offices?includeArchived=true")).toBe(1);
    expect(callsTo("/attendance/enrolments?includeHistory=true")).toBe(1);
    if (data.tab === "report") {
      expect(data.offices).toEqual({
        ok: true,
        data: [
          { id: "o-1", name: "Andheri", archived: false },
          { id: "o-2", name: "Old Branch", archived: true },
        ],
      });
      expect(data.employees).toEqual({
        ok: true,
        data: [{ id: "u-1", name: "Priya Nair", phone: "+919876543210", employeeCode: "EMP-1" }],
      });
    }
  });

  it("degrades dead scope lists without failing the report tab", async () => {
    writeSession({ token: "tok-1", name: "Beta" });
    setRespond((url) =>
      url.includes("/attendance/offices") || url.includes("/attendance/enrolments")
        ? jsonResponse({}, 500)
        : respondDefault(url),
    );
    const data = (await adminAttendanceLoader(
      attendanceArgs("/admin/company/attendance?tab=report"),
    )) as Extract<Awaited<ReturnType<typeof adminAttendanceLoader>>, { state: "ok" }>;
    expect(data.state).toBe("ok");
    if (data.tab === "report") {
      expect(data.offices).toEqual({ ok: false });
      expect(data.employees).toEqual({ ok: false });
      expect(data.history.ok).toBe(true);
    }
  });

  it("a dead month table fails loudly, keeping the month tab for the retry", async () => {
    writeSession({ token: "tok-1", name: "Beta" });
    setRespond((url) =>
      url.includes("/attendance/monthly") ? jsonResponse({}, 500) : respondDefault(url),
    );
    const data = await adminAttendanceLoader(attendanceArgs("/admin/company/attendance"));
    expect(data.state).toBe("failed");
    expect(data.state === "failed" && data.tab).toBe("month");
  });

  it("a dead report history degrades to its own retry, still on the report tab", async () => {
    writeSession({ token: "tok-1", name: "Beta" });
    setRespond((url) =>
      url.includes("/api/v1/reports") ? jsonResponse({}, 500) : respondDefault(url),
    );
    const data = (await adminAttendanceLoader(
      attendanceArgs("/admin/company/attendance?tab=report"),
    )) as Extract<Awaited<ReturnType<typeof adminAttendanceLoader>>, { state: "ok" }>;
    expect(data.state).toBe("ok");
    expect(data.tab).toBe("report");
    expect(data.tab === "report" && data.history.ok).toBe(false);
  });

  it("a member hand-typing the attendance address is sent home, not shown owner data", async () => {
    meRole = "member";
    writeSession({ token: "tok-1", name: "Priya" });
    await expectRedirect(
      adminAttendanceLoader(attendanceArgs("/admin/company/attendance?tab=report")),
      "/admin?denied=%2Fadmin%2Fcompany%2Fattendance",
    );
  });
});
