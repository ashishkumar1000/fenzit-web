import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { loadRunsTab } from "./payrollRunLoaders";
import type { PayrollMonthStatusView } from "./payrollViews";
import type { LockView, PayrollRunView } from "./payrollRunApi";
import {
  clearApiBase,
  installFetchMock,
  jsonResponse,
  restoreFetchMock,
  sentRequests,
  setRespond,
  useApiBase,
} from "../../testing/fetchMock";
import { runRow } from "../../testing/payrollPageKit";

// The Runs tab's loader (28-5 D1/D2/D17): the backend's `runnableMonth` is the
// page's month — never the newest run's month and never the browser's clock.
// `?month=` is honoured only as a named month (History's read-only view), a
// malformed value falls back to the salary month, and a dead salary-month read
// is a failed tab, never a guessed month.

function status(overrides: Partial<PayrollMonthStatusView> = {}): PayrollMonthStatusView {
  return {
    month: "2026-11",
    runnableMonth: "2026-11",
    canRun: true,
    runBlockedReason: null,
    reminderPhase: "due",
    pendingLeaveRequests: 0,
    missingCheckouts: 0,
    divisorConvention: "fixed-26",
    lastRunDivisor: null,
    locked: false,
    canLock: true,
    lockBlockedReason: null,
    ownerName: "Ravi Kumar",
    ...overrides,
  };
}

const world = {
  current: status(),
  byMonth: {} as Record<string, PayrollMonthStatusView | "fail">,
  history: [] as PayrollRunView[],
  lock: null as LockView | null,
};

function respond(url: string): Response {
  const pathname = new URL(url).pathname;
  if (pathname.endsWith("/payroll/months/current")) return jsonResponse(world.current);
  const lock = /\/payroll\/months\/([\d-]+)\/lock$/.exec(pathname);
  if (lock !== null) {
    return world.lock === null
      ? jsonResponse({ error_code: "RESOURCE_NOT_FOUND", message: "not locked" }, 404)
      : jsonResponse(world.lock);
  }
  const month = /\/payroll\/months\/([\d-]+)$/.exec(pathname);
  if (month !== null) {
    const answer = world.byMonth[month[1]];
    if (answer === "fail") {
      return jsonResponse({ error_code: "INTERNAL_ERROR", message: "boom" }, 500);
    }
    return jsonResponse(answer ?? { ...world.current, month: month[1] });
  }
  if (pathname.endsWith("/payroll/runs")) return jsonResponse(world.history);
  if (pathname.endsWith("/payroll/off-cycle-lines")) return jsonResponse([]);
  if (pathname.endsWith("/members")) return jsonResponse([]);
  return jsonResponse({});
}

function runsRequest(search = ""): Request {
  return new Request(`https://api.test.example/admin/company/payroll?tab=runs${search}`);
}

/** The named-month status reads, one per month asked for by name. */
function namedMonthReads(): string[] {
  return sentRequests()
    .map((request) => new URL(request.url).pathname)
    .map((pathname) => /\/payroll\/months\/([\d-]+)$/.exec(pathname)?.[1] ?? null)
    .filter((month): month is string => month !== null && month !== "current");
}

/** The GET lock reads, one per month whose lock view was requested. */
function lockRequests(): string[] {
  return sentRequests()
    .filter((request) => request.method === "GET")
    .map((request) => new URL(request.url).pathname)
    .map((pathname) => /\/payroll\/months\/([\d-]+)\/lock$/.exec(pathname)?.[1] ?? null)
    .filter((month): month is string => month !== null);
}

const LOCK: LockView = {
  month: "2026-11",
  lockedAt: "2026-11-25T04:00:00.000Z",
  lockedBy: "u-owner",
  confirmation: {
    statement: "You cannot make any changes to salary, deductions or attendance for this month.",
    permanence:
      "Once the month is locked, it cannot be opened again. You cannot run the salary again or change any payslip.",
    remedy:
      "If anything is missed, you can add it to the next month's salary. It will be paid along with the next month's salary.",
  },
};

beforeAll(() => useApiBase());
afterAll(() => clearApiBase());

beforeEach(() => {
  installFetchMock();
  world.current = status();
  world.byMonth = {};
  world.history = [];
  world.lock = null;
  setRespond(respond);
});

afterEach(() => restoreFetchMock());

describe("loadRunsTab: the salary month is the backend's", () => {
  it("opens on runnableMonth, not on the newest run's month", async () => {
    // The BE says November is the salary month while a December run already
    // exists in the history — the old "newest run wins" rule is gone.
    world.history = [runRow({ month: "2026-12" }), runRow({ month: "2026-11" })];

    const data = await loadRunsTab(runsRequest(), "tok-1", "runs");

    expect(data.state).toBe("ok");
    if (data.state !== "ok" || data.tab !== "runs") throw new Error("expected a runs tab");
    expect(data.month).toBe("2026-11");
    expect(data.salaryMonth).toBe("2026-11");
    expect(data.viewingOther).toBe(false);
    // The chosen month's own run — not the newer December row.
    expect(data.run?.month).toBe("2026-11");
    // No status read for the newest run's month.
    expect(namedMonthReads()).toEqual([]);
  });

  it("treats a `?month=` equal to the salary month as the normal view", async () => {
    const data = await loadRunsTab(runsRequest("&month=2026-11"), "tok-1", "runs");

    if (data.state !== "ok" || data.tab !== "runs") throw new Error("expected a runs tab");
    expect(data.viewingOther).toBe(false);
    // The salary-month answer is reused — no second status read.
    expect(namedMonthReads()).toEqual([]);
  });
});

describe("loadRunsTab: a named month from History", () => {
  it("fetches that month's own status and marks it read-only", async () => {
    world.byMonth["2026-10"] = status({ month: "2026-10", runnableMonth: "2026-11" });
    world.history = [runRow({ month: "2026-10" })];

    const data = await loadRunsTab(runsRequest("&month=2026-10"), "tok-1", "runs");

    if (data.state !== "ok" || data.tab !== "runs") throw new Error("expected a runs tab");
    expect(data.month).toBe("2026-10");
    expect(data.salaryMonth).toBe("2026-11");
    expect(data.viewingOther).toBe(true);
    expect(data.run?.month).toBe("2026-10");
    expect(namedMonthReads()).toEqual(["2026-10"]);
    // An unlocked month never asks for its lock view (the BE 404s it by
    // contract). Extra payments are no longer read here (28-15 changed this
    // requirement: they have their own tab).
    expect(lockRequests()).toEqual([]);
    if (data.lock.ok) expect(data.lock.data).toBeNull();
    expect(sentRequests().some((request) => request.url.includes("/payroll/off-cycle-lines"))).toBe(
      false,
    );
  });

  it("calls a future month a different month, never a past one", async () => {
    const data = await loadRunsTab(runsRequest("&month=2027-01"), "tok-1", "runs");

    if (data.state !== "ok" || data.tab !== "runs") throw new Error("expected a runs tab");
    expect(data.month).toBe("2027-01");
    expect(data.viewingOther).toBe(true);
    expect(namedMonthReads()).toEqual(["2027-01"]);
  });

  it.each(["&month=2026-13", "&month=2026-1", "&month=abc", "&month="])(
    "falls back to the salary month for a malformed month (%s)",
    async (search) => {
      const data = await loadRunsTab(runsRequest(search), "tok-1", "runs");

      if (data.state !== "ok" || data.tab !== "runs") throw new Error("expected a runs tab");
      expect(data.month).toBe("2026-11");
      expect(data.viewingOther).toBe(false);
      expect(namedMonthReads()).toEqual([]);
    },
  );

  it("keeps the tab when the named month's status read fails", async () => {
    world.byMonth["2026-10"] = "fail";

    const data = await loadRunsTab(runsRequest("&month=2026-10"), "tok-1", "runs");

    if (data.state !== "ok" || data.tab !== "runs") throw new Error("expected a runs tab");
    expect(data.month).toBe("2026-10");
    expect(data.monthStatus.ok).toBe(false);
  });
});

describe("loadRunsTab: the lock read is gated on the month status", () => {
  it("skips the lock endpoint for an unlocked salary month (no 404 request)", async () => {
    const data = await loadRunsTab(runsRequest(), "tok-1", "runs");

    if (data.state !== "ok" || data.tab !== "runs") throw new Error("expected a runs tab");
    expect(data.monthStatus.ok).toBe(true);
    if (data.monthStatus.ok) expect(data.monthStatus.data.locked).toBe(false);
    expect(lockRequests()).toEqual([]);
    expect(data.lock).toEqual({ ok: true, data: null });
  });

  it("skips the lock endpoint when the legacy status omits the locked flag", async () => {
    world.current = { ...status(), locked: undefined as unknown as boolean };

    const data = await loadRunsTab(runsRequest(), "tok-1", "runs");

    if (data.state !== "ok" || data.tab !== "runs") throw new Error("expected a runs tab");
    expect(lockRequests()).toEqual([]);
    expect(data.lock).toEqual({ ok: true, data: null });
  });

  it("fetches and parses the lock view for a locked salary month", async () => {
    world.current = status({ locked: true });
    world.lock = LOCK;

    const data = await loadRunsTab(runsRequest(), "tok-1", "runs");

    if (data.state !== "ok" || data.tab !== "runs") throw new Error("expected a runs tab");
    expect(lockRequests()).toEqual(["2026-11"]);
    expect(data.lock).toEqual({ ok: true, data: LOCK });
  });

  it("degrades a 404 lock read for a locked month to no lock view", async () => {
    world.current = status({ locked: true });
    // The status says locked but the lock row is not readable yet (race).
    world.lock = null;

    const data = await loadRunsTab(runsRequest(), "tok-1", "runs");

    if (data.state !== "ok" || data.tab !== "runs") throw new Error("expected a runs tab");
    expect(data.monthStatus.ok).toBe(true);
    if (data.monthStatus.ok) expect(data.monthStatus.data.locked).toBe(true);
    expect(lockRequests()).toEqual(["2026-11"]);
    expect(data.lock).toEqual({ ok: true, data: null });
  });

  it("fetches the lock view for a locked named month, never another month's lock", async () => {
    world.byMonth["2026-10"] = status({ month: "2026-10", locked: true });
    world.lock = { ...LOCK, month: "2026-10" };

    const data = await loadRunsTab(runsRequest("&month=2026-10"), "tok-1", "runs");

    if (data.state !== "ok" || data.tab !== "runs") throw new Error("expected a runs tab");
    expect(lockRequests()).toEqual(["2026-10"]);
    expect(data.lock).toEqual({ ok: true, data: { ...LOCK, month: "2026-10" } });
  });

  it("skips the lock endpoint for an unlocked named month", async () => {
    world.byMonth["2026-10"] = status({ month: "2026-10", locked: false });

    const data = await loadRunsTab(runsRequest("&month=2026-10"), "tok-1", "runs");

    if (data.state !== "ok" || data.tab !== "runs") throw new Error("expected a runs tab");
    expect(data.month).toBe("2026-10");
    expect(data.viewingOther).toBe(true);
    expect(namedMonthReads()).toEqual(["2026-10"]);
    expect(data.monthStatus.ok).toBe(true);
    if (data.monthStatus.ok) expect(data.monthStatus.data.locked).toBe(false);
    expect(lockRequests()).toEqual([]);
    expect(data.lock).toEqual({ ok: true, data: null });
  });

  it("skips the lock read when the salary month status fails", async () => {
    setRespond((url) => {
      if (new URL(url).pathname.endsWith("/payroll/months/current")) {
        return jsonResponse({ error_code: "INTERNAL_ERROR", message: "boom" }, 500);
      }
      return respond(url);
    });

    const data = await loadRunsTab(runsRequest(), "tok-1", "runs");

    expect(data.state).toBe("failed");
    expect(data.tab).toBe("runs");
    expect(lockRequests()).toEqual([]);
  });

  it("settles a failed lock read for a locked month without failing the tab", async () => {
    world.current = status({ locked: true });
    setRespond((url) => {
      if (/\/payroll\/months\/[\d-]+\/lock$/.test(new URL(url).pathname)) {
        return jsonResponse({ error_code: "INTERNAL_ERROR", message: "boom" }, 500);
      }
      return respond(url);
    });

    const data = await loadRunsTab(runsRequest(), "tok-1", "runs");

    if (data.state !== "ok" || data.tab !== "runs") throw new Error("expected a runs tab");
    expect(lockRequests()).toEqual(["2026-11"]);
    expect(data.lock).toEqual({ ok: false });
  });

  it("skips the lock read when the named month's status read fails", async () => {
    world.byMonth["2026-10"] = "fail";

    const data = await loadRunsTab(runsRequest("&month=2026-10"), "tok-1", "runs");

    if (data.state !== "ok" || data.tab !== "runs") throw new Error("expected a runs tab");
    expect(data.monthStatus.ok).toBe(false);
    expect(lockRequests()).toEqual([]);
    expect(data.lock).toEqual({ ok: false });
  });
});

describe("loadRunsTab: a dead salary-month read", () => {
  it("rejects a malformed runnableMonth instead of making it the page's month", async () => {
    world.current = status({ runnableMonth: "not-a-month" });

    const data = await loadRunsTab(runsRequest(), "tok-1", "runs");

    expect(data.state).toBe("failed");
    expect(namedMonthReads()).toEqual([]);
  });

  it("is the tab's failed state, never a guessed month", async () => {
    setRespond((url) => {
      const pathname = new URL(url).pathname;
      if (pathname.endsWith("/payroll/months/current")) {
        return jsonResponse({ error_code: "INTERNAL_ERROR", message: "boom" }, 500);
      }
      return respond(url);
    });

    const data = await loadRunsTab(runsRequest("&month=2026-10"), "tok-1", "runs");

    expect(data.state).toBe("failed");
    expect(data.tab).toBe("runs");
    // Not even the named month was asked for.
    expect(namedMonthReads()).toEqual([]);
  });
});
