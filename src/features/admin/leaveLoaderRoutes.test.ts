import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import type { LoaderFunctionArgs } from "react-router";
import { adminLeaveLoader } from "./leaveLoaders";
import { resetLeaveSummaryCacheForTests } from "./leaveSummaryCache";
import { writeSession } from "../../services/session";
import {
  clearApiBase,
  installFetchMock,
  jsonResponse,
  restoreFetchMock,
  sentRequests,
  setRespond,
  useApiBase,
} from "../../testing/fetchMock";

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
  isOwner: true,
};

const ROW = {
  id: "r-1",
  employeeId: "u-emp-1",
  employeeName: "Asha V",
  employeeCode: "EMP-001",
  startDate: "2026-11-17",
  endDate: "2026-11-20",
  part: "full_day",
  reason: "Family function",
  createdAt: "2026-11-10T12:30:00.000Z",
  status: "pending",
  workingDays: 4,
  totalDays: 4,
  dates: [
    { date: "2026-11-17", state: "pending" },
    { date: "2026-11-18", state: "pending" },
    { date: "2026-11-19", state: "pending" },
    { date: "2026-11-20", state: "pending" },
  ],
};

function leaveArgs(path: string): LoaderFunctionArgs {
  return {
    request: new Request(`https://console.test${path}`),
    params: {},
    context: {},
  } as unknown as LoaderFunctionArgs;
}

function overview(year: string) {
  return {
    year,
    holidays: [],
    offices: [],
    unassignedCount: 0,
    weeklyOffDefaults: [{ valid: "[2026-01-01,)", days: [1, 7] }],
  };
}

function respondDefault(url: string): Response {
  if (url.endsWith("/users/me")) return jsonResponse(OWNER);
  const { pathname, search } = new URL(url);
  if (pathname.endsWith("/attendance/leave/types")) return jsonResponse([]);
  if (pathname.endsWith("/attendance/leave/summary")) {
    return jsonResponse({
      activeEmployees: 5,
      counts: { pending: 1, approved: 0, revoked: 0, cancelled: 0, rejected: 0 },
    });
  }
  if (pathname.endsWith("/attendance/leave")) {
    if (search.includes("from=")) {
      return jsonResponse({ data: [], nextCursor: null, hasMore: false });
    }
    return jsonResponse({ data: [ROW], nextCursor: null, hasMore: false });
  }
  if (pathname.endsWith("/coverage")) {
    return jsonResponse({ officeName: "MG Road", availableCount: 1, onDutyName: "Priya" });
  }
  if (pathname.endsWith("/balances")) {
    return jsonResponse([
      {
        typeId: "t-earned",
        code: "earned",
        name: "Earned Leave",
        accrualMode: "monthly",
        accrualDays: 1,
        enabled: true,
        credits: 0,
        accrued: 8,
        carryForward: 0,
        consumed: 4,
        remaining: 4,
      },
    ]);
  }
  if (pathname.endsWith("/attendance/holidays/overview")) {
    const year = new URL(url).searchParams.get("year") ?? "2026";
    return jsonResponse(overview(year));
  }
  if (pathname.endsWith("/attendance/holidays")) return jsonResponse([]);
  throw new TypeError(`offline in tests: ${url}`);
}

async function redirectLocation(promise: Promise<unknown>): Promise<string | null> {
  try {
    await promise;
  } catch (error) {
    expect(error).toBeInstanceOf(Response);
    return (error as Response).headers.get("Location");
  }
  throw new Error("expected a redirect response");
}

beforeAll(() => {
  useApiBase();
});

afterAll(() => {
  clearApiBase();
});

beforeEach(() => {
  installFetchMock();
  resetLeaveSummaryCacheForTests();
  writeSession({ token: "tok-1", name: "Ravi" });
  setRespond(respondDefault);
});

afterEach(() => {
  restoreFetchMock();
  resetLeaveSummaryCacheForTests();
  window.localStorage.clear();
});

describe("adminLeaveLoader: canonical URLs", () => {
  it("leaves the bare path and already-valid addresses untouched", async () => {
    const bare = await adminLeaveLoader(leaveArgs("/admin/company/leave"));
    expect(bare.state).toBe("ok");
    const valid = await adminLeaveLoader(
      leaveArgs("/admin/company/leave?tab=requests&status=pending&selected=r-1"),
    );
    expect(valid.state).toBe("ok");
    const calendar = await adminLeaveLoader(
      leaveArgs("/admin/company/leave?tab=calendar&month=2026-11"),
    );
    expect(calendar.state).toBe("ok");
    const plainCalendar = await adminLeaveLoader(leaveArgs("/admin/company/leave?tab=calendar"));
    expect(plainCalendar.state).toBe("ok");
  });

  it("feeds the canonical calendar redirect target back without looping", async () => {
    const target = await redirectLocation(
      adminLeaveLoader(leaveArgs("/admin/company/leave?tab=calendar&month=bad")),
    );
    expect(target).toBe("/admin/company/leave?tab=calendar");
    const loaded = await adminLeaveLoader(leaveArgs(target!));
    expect(loaded.state).toBe("ok");
    if (loaded.state === "ok") {
      expect(loaded.tab).toBe("calendar");
      if (loaded.tab === "calendar") expect(loaded.month).toMatch(/^\d{4}-\d{2}$/);
    }
  });

  it("canonicalises an unknown tab to the default requests URL", async () => {
    expect(
      await redirectLocation(adminLeaveLoader(leaveArgs("/admin/company/leave?tab=nonsense"))),
    ).toBe("/admin/company/leave?tab=requests");
    expect(sentRequests().filter((request) => !request.url.endsWith("/users/me"))).toHaveLength(0);
  });

  it("canonicalises an invalid or empty calendar month", async () => {
    expect(
      await redirectLocation(
        adminLeaveLoader(leaveArgs("/admin/company/leave?tab=calendar&month=bad")),
      ),
    ).toBe("/admin/company/leave?tab=calendar");
    expect(
      await redirectLocation(
        adminLeaveLoader(leaveArgs("/admin/company/leave?tab=calendar&month=")),
      ),
    ).toBe("/admin/company/leave?tab=calendar");
  });

  it("drops invalid/default request params while preserving valid filters", async () => {
    expect(
      await redirectLocation(
        adminLeaveLoader(leaveArgs("/admin/company/leave?tab=requests&status=bogus&q=Asha")),
      ),
    ).toBe("/admin/company/leave?tab=requests&q=Asha");
    expect(
      await redirectLocation(
        adminLeaveLoader(leaveArgs("/admin/company/leave?tab=requests&status=all")),
      ),
    ).toBe("/admin/company/leave?tab=requests");
    expect(
      await redirectLocation(
        adminLeaveLoader(
          leaveArgs("/admin/company/leave?tab=requests&q=&month=&cursor=&selected="),
        ),
      ),
    ).toBe("/admin/company/leave?tab=requests");
  });

  it("redirects a stale selected id after the list confirms it is absent", async () => {
    expect(
      await redirectLocation(
        adminLeaveLoader(leaveArgs("/admin/company/leave?tab=requests&selected=r-ghost")),
      ),
    ).toBe("/admin/company/leave?tab=requests");
    expect(
      sentRequests().some((request) => new URL(request.url).pathname.endsWith("/attendance/leave")),
    ).toBe(true);
    expect(sentRequests().some((request) => request.url.includes("/balances"))).toBe(false);
  });

  it("keeps a non-cursor page failure as a failed tab instead of redirecting", async () => {
    setRespond((url) => {
      const { pathname, search } = new URL(url);
      if (pathname.endsWith("/attendance/leave") && !search.includes("from=")) {
        return jsonResponse({ error_code: "VALIDATION_ERROR", message: "bad" }, 400);
      }
      return respondDefault(url);
    });
    expect(await adminLeaveLoader(leaveArgs("/admin/company/leave?tab=requests"))).toEqual({
      state: "failed",
      tab: "requests",
    });
  });

  it("redirects a backend-rejected cursor back to the cursor-less address", async () => {
    setRespond((url) => {
      if (url.includes("/attendance/leave") && url.includes("cursor=bad")) {
        return jsonResponse({ error_code: "VALIDATION_ERROR", message: "Invalid cursor" }, 400);
      }
      return respondDefault(url);
    });
    expect(
      await redirectLocation(
        adminLeaveLoader(leaveArgs("/admin/company/leave?tab=requests&cursor=bad")),
      ),
    ).toBe("/admin/company/leave?tab=requests");
  });
});

describe("adminLeaveLoader: calendar tenant calendar reads", () => {
  it("fetches weekly-off defaults from the overview for the touched years and degrades failures to null", async () => {
    const ok = await adminLeaveLoader(leaveArgs("/admin/company/leave?tab=calendar&month=2026-11"));
    expect(ok.state).toBe("ok");
    if (ok.state === "ok" && ok.tab === "calendar") {
      expect(ok.weeklyOffDefaults).toEqual([{ valid: "[2026-01-01,)", days: [1, 7] }]);
      expect(ok.holidays).toEqual([]);
    }
    const overviewCalls = sentRequests()
      .map((request) => request.url)
      .filter((url) => url.includes("/attendance/holidays/overview"));
    expect(overviewCalls.some((url) => url.includes("year=2026"))).toBe(true);

    installFetchMock();
    writeSession({ token: "tok-1", name: "Ravi" });
    setRespond((url) => {
      if (url.includes("/attendance/holidays/overview")) {
        return jsonResponse({ message: "boom" }, 500);
      }
      return respondDefault(url);
    });
    const degraded = await adminLeaveLoader(
      leaveArgs("/admin/company/leave?tab=calendar&month=2026-11"),
    );
    expect(degraded.state).toBe("ok");
    if (degraded.state === "ok" && degraded.tab === "calendar") {
      expect(degraded.weeklyOffDefaults).toBeNull();
    }
  });

  it("merges distinct year rules, sorts them, and keeps rules when one year fails", async () => {
    const todayYear = String(new Date().getFullYear());
    const nextYear = String(Number(todayYear) + 1);
    const month = `${nextYear}-06`;
    setRespond((url) => {
      if (url.includes("/attendance/holidays/overview")) {
        const year = new URL(url).searchParams.get("year");
        if (year === nextYear) {
          return jsonResponse({
            ...overview(nextYear),
            weeklyOffDefaults: [{ valid: "[2025-01-01,2026-06-01)", days: [7] }],
          });
        }
        if (year === todayYear) {
          return jsonResponse({
            ...overview(todayYear),
            weeklyOffDefaults: [{ valid: "[2026-06-01,)", days: [1, 7] }],
          });
        }
        return jsonResponse({ message: "boom" }, 500);
      }
      return respondDefault(url);
    });
    const data = await adminLeaveLoader(
      leaveArgs(`/admin/company/leave?tab=calendar&month=${month}`),
    );
    expect(data.state).toBe("ok");
    if (data.state === "ok" && data.tab === "calendar") {
      expect(data.weeklyOffDefaults).toEqual([
        { valid: "[2025-01-01,2026-06-01)", days: [7] },
        { valid: "[2026-06-01,)", days: [1, 7] },
      ]);
    }
    const years = sentRequests()
      .map((request) => request.url)
      .filter((url) => url.includes("/attendance/holidays/overview"))
      .map((url) => new URL(url).searchParams.get("year"));
    expect(new Set(years)).toEqual(new Set([todayYear, nextYear]));
    expect(years).toHaveLength(2);

    // One failing touched year keeps the other year's rules (null only when
    // every overview read failed).
    installFetchMock();
    writeSession({ token: "tok-1", name: "Ravi" });
    setRespond((url) => {
      if (url.includes("/attendance/holidays/overview")) {
        const year = new URL(url).searchParams.get("year");
        if (year === todayYear) return jsonResponse({ message: "boom" }, 500);
        return jsonResponse({
          ...overview(String(year)),
          weeklyOffDefaults: [{ valid: "[2026-06-01,)", days: [1, 7] }],
        });
      }
      return respondDefault(url);
    });
    const partial = await adminLeaveLoader(
      leaveArgs(`/admin/company/leave?tab=calendar&month=${month}`),
    );
    expect(partial.state).toBe("ok");
    if (partial.state === "ok" && partial.tab === "calendar") {
      expect(partial.weeklyOffDefaults).toEqual([{ valid: "[2026-06-01,)", days: [1, 7] }]);
    }
  });
});

describe("adminLeaveLoader: summary degrade boundaries", () => {
  it("keeps the requests tab with null counts when the summary read fails", async () => {
    setRespond((url) => {
      if (url.endsWith("/attendance/leave/summary")) {
        return jsonResponse({ message: "boom" }, 500);
      }
      return respondDefault(url);
    });
    const data = await adminLeaveLoader(leaveArgs("/admin/company/leave?tab=requests"));
    expect(data.state).toBe("ok");
    if (data.state === "ok" && data.tab === "requests") expect(data.counts).toBeNull();
  });

  it("redirects to login when the summary read loses auth", async () => {
    setRespond((url) => {
      if (url.endsWith("/attendance/leave/summary")) {
        return jsonResponse({ error_code: "UNAUTHORIZED" }, 401);
      }
      return respondDefault(url);
    });
    expect(
      await redirectLocation(adminLeaveLoader(leaveArgs("/admin/company/leave?tab=requests"))),
    ).toBe("/login");
  });

  it("rethrows a failed summary read when the navigation is already aborted", async () => {
    setRespond((url) => {
      if (url.endsWith("/attendance/leave/summary")) {
        return jsonResponse({ message: "boom" }, 500);
      }
      return respondDefault(url);
    });
    const controller = new AbortController();
    controller.abort();
    const request = new Request("https://console.test/admin/company/leave?tab=requests", {
      signal: controller.signal,
    });
    await expect(
      adminLeaveLoader({ request, params: {}, context: {} } as unknown as LoaderFunctionArgs),
    ).rejects.toBeDefined();
  });
});
