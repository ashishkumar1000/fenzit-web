import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { loadProfilePayroll } from "./employeeProfilePayrollLoader";
import type { EmployeeProfile } from "./employeeProfileApi";
import {
  clearApiBase,
  installFetchMock,
  jsonResponse,
  restoreFetchMock,
  sentRequests,
  setRespond,
  useApiBase,
} from "../../testing/fetchMock";

// The profile's Payroll tab: the Extras card reads this one employee's lines
// by membershipId (never userId), follows the same month rule as the Extra
// Payments tab, and a failed extras read never blanks the other cards.

const SALARY_MONTH = "2026-11";
const member = { userId: "u-a", membershipId: "m-a" } as EmployeeProfile;

function line(id: string, membershipId: string) {
  return { id, membershipId, month: SALARY_MONTH, label: "Bonus", amount: 100 };
}

type Answers = {
  extras?: () => Response;
  days?: () => Response;
  payslips?: () => Response;
  structures?: () => Response;
  /** When set, a payslip exists only for these months (by the requested ?month=). */
  slipMonths?: string[];
  current?: { locked: boolean };
  other?: { locked: boolean };
};

function serve(a: Answers = {}) {
  setRespond((url) => {
    const { pathname } = new URL(url);
    if (pathname.endsWith("/payroll/months/current")) {
      return jsonResponse({ runnableMonth: SALARY_MONTH, locked: a.current?.locked ?? false });
    }
    if (/\/payroll\/months\/\d{4}-\d{2}$/.test(pathname)) {
      return jsonResponse({ runnableMonth: SALARY_MONTH, locked: a.other?.locked ?? false });
    }
    if (pathname.endsWith("/payroll/off-cycle-lines")) {
      return a.extras?.() ?? jsonResponse([line("l-1", "m-a")]);
    }
    if (pathname.endsWith("/attendance/day-statuses")) {
      return a.days?.() ?? jsonResponse({ days: [] });
    }
    if (pathname.endsWith("/salary-structures")) return a.structures?.() ?? jsonResponse([]);
    if (pathname.endsWith("/payroll/payslips")) {
      if (a.payslips) return a.payslips();
      if (a.slipMonths) {
        const asked = new URL(url).searchParams.get("month") ?? "";
        return jsonResponse(
          a.slipMonths.includes(asked) ? [{ id: "p-x", membershipId: "m-a", month: asked }] : [],
        );
      }
      return jsonResponse([
        { id: "p-1", membershipId: "m-a", month: SALARY_MONTH },
        { id: "p-2", membershipId: "m-other", month: SALARY_MONTH },
      ]);
    }
    return jsonResponse({});
  });
}

const load = (query = "", who: EmployeeProfile = member) =>
  loadProfilePayroll(
    new Request(`http://localhost/admin/company/employees/u-a${query}`),
    "tok-1",
    who,
  );

const extrasRequests = () =>
  sentRequests().filter((r) => new URL(r.url).pathname.endsWith("/payroll/off-cycle-lines"));

beforeAll(() => useApiBase());
afterAll(() => clearApiBase());
beforeEach(() => installFetchMock());
afterEach(() => restoreFetchMock());

describe("loadProfilePayroll: the extras read", () => {
  it("filters by membershipId, never by userId", async () => {
    serve();
    await load();
    const params = new URL(extrasRequests()[0].url).searchParams;
    expect(params.get("membershipId")).toBe("m-a");
    expect(params.get("month")).toBe(SALARY_MONTH);
    expect(extrasRequests()[0].url).not.toContain("u-a");
  });

  it("shows the month named in ?month= when it is valid", async () => {
    serve();
    const { extras } = await load("?month=2026-10");
    expect(new URL(extrasRequests()[0].url).searchParams.get("month")).toBe("2026-10");
    expect(extras).toMatchObject({
      ok: true,
      data: { month: "2026-10", salaryMonth: SALARY_MONTH },
    });
  });

  it.each(["garbage", "2026-13", "2026-00", "2026-1", "", "2026-10-01", "202610"])(
    "falls back to the BE's salary month for ?month=%p",
    async (bad) => {
      serve();
      const { extras } = await load(`?month=${encodeURIComponent(bad)}`);
      expect(extras).toMatchObject({ ok: true, data: { month: SALARY_MONTH } });
      expect(new URL(extrasRequests()[0].url).searchParams.get("month")).toBe(SALARY_MONTH);
    },
  );

  it("takes monthLocked from the current status when showing the salary month", async () => {
    serve({ current: { locked: true }, other: { locked: false } });
    const { extras } = await load();
    expect(extras).toMatchObject({ ok: true, data: { monthLocked: true } });
    const statusReads = sentRequests().filter((r) => /\/payroll\/months\//.test(r.url));
    expect(statusReads).toHaveLength(1);
  });

  it("takes monthLocked from the month's own status for any other month", async () => {
    serve({ current: { locked: false }, other: { locked: true } });
    const { extras } = await load("?month=2026-10");
    expect(extras).toMatchObject({ ok: true, data: { monthLocked: true } });
    serve({ current: { locked: true }, other: { locked: false } });
    const open = await load("?month=2026-10");
    expect(open.extras).toMatchObject({ ok: true, data: { monthLocked: false } });
  });

  it("drops lines the BE returned for a different membership", async () => {
    serve({
      extras: () => jsonResponse([line("l-1", "m-a"), line("l-2", "m-b"), line("l-3", "m-a")]),
    });
    const { extras } = await load();
    expect(extras.ok && extras.data.lines.map((l) => l.id)).toEqual(["l-1", "l-3"]);
  });

  it("an employee with no lines has an honest empty list", async () => {
    serve({ extras: () => jsonResponse([]) });
    const { extras } = await load();
    expect(extras).toMatchObject({ ok: true, data: { lines: [] } });
  });
});

describe("loadProfilePayroll: isolation of the extras slice", () => {
  it("a failed extras read leaves structures and payslips intact", async () => {
    serve({ extras: () => jsonResponse({ message: "boom" }, 500) });
    const result = await load();
    expect(result.extras).toEqual({ ok: false });
    expect(result.structures).toEqual({ ok: true, data: [] });
    expect(result.payslips.ok).toBe(true);
    expect(result.payslips.ok && result.payslips.data.every((p) => p.membershipId === "m-a")).toBe(
      true,
    );
    expect(result.payslips.ok && result.payslips.data.length).toBeGreaterThan(0);
  });

  it("an empty membershipId fails extras and sends no off-cycle request", async () => {
    serve();
    const result = await load("", { ...member, membershipId: "" });
    expect(result.extras).toEqual({ ok: false });
    expect(extrasRequests()).toHaveLength(0);
    expect(result.payslips.ok).toBe(true);
  });

  it("one failed month blanks every payslip and hides the breakup without a day read", async () => {
    serve({ payslips: () => jsonResponse({ error_code: "INTERNAL_ERROR" }, 500) });
    const result = await load();
    expect(result.payslips).toEqual({ ok: false });
    expect(result.breakup).toEqual({ ok: true, data: null });
    expect(result.extras.ok).toBe(true);
    expect(sentRequests().some((r) => r.url.includes("/attendance/day-statuses"))).toBe(false);
  });

  it("a 404 structure read is an honest empty list", async () => {
    serve({
      structures: () => jsonResponse({ error_code: "RESOURCE_NOT_FOUND", message: "none" }, 404),
    });
    const result = await load();
    expect(result.structures).toEqual({ ok: true, data: [] });
  });

  it("any other structure failure blanks only that card", async () => {
    serve({ structures: () => jsonResponse({ error_code: "INTERNAL_ERROR" }, 500) });
    const result = await load();
    expect(result.structures).toEqual({ ok: false });
    expect(result.payslips.ok).toBe(true);
    expect(result.extras.ok).toBe(true);
  });

  it("a 401 or 403 structure refusal is not hidden as a quiet card failure", async () => {
    for (const status of [401, 403]) {
      installFetchMock();
      serve({
        structures: () =>
          jsonResponse({ error_code: status === 401 ? "UNAUTHORIZED" : "FORBIDDEN" }, status),
      });
      let thrown: unknown = null;
      try {
        await load();
      } catch (error) {
        thrown = error;
      }
      expect(thrown).toMatchObject({ status });
    }
  });
});

describe("loadProfilePayroll: the day-by-day breakup", () => {
  const dayRequest = () =>
    new URL(sentRequests().find((r) => r.url.includes("/attendance/day-statuses"))!.url);

  it("asks for the user's days over the calendar month when the slip has no wage period", async () => {
    serve();
    await load();
    const q = dayRequest().searchParams;
    expect(q.get("employeeId")).toBe("u-a");
    expect(q.get("from")).toBe("2026-11-01");
    expect(q.get("to")).toBe("2026-11-30");
  });

  it("a failed day-statuses read blanks only the breakup", async () => {
    serve({ days: () => jsonResponse({ message: "boom" }, 500) });
    const result = await load();
    expect(result.breakup).toEqual({ ok: false });
    expect(result.payslips.ok).toBe(true);
    expect(result.structures.ok).toBe(true);
  });

  it("follows ?month=: a month with no payslip hides the breakup and sends no day read", async () => {
    serve();
    const result = await load("?month=2026-10");
    expect(result.breakup).toEqual({ ok: true, data: null });
    expect(sentRequests().some((r) => r.url.includes("/attendance/day-statuses"))).toBe(false);
  });

  it("a picked month that has a slip is explained over its own dates", async () => {
    serve();
    const result = await load("?month=2026-11");
    expect(result.breakup.ok && result.breakup.data?.month).toBe("2026-11");
    expect(dayRequest().searchParams.get("from")).toBe("2026-11-01");
  });

  it("a picked month older than the recent three is read on its own", async () => {
    serve({ slipMonths: ["2026-05"] });
    const result = await load("?month=2026-05");
    expect(
      sentRequests().some(
        (r) => r.url.includes("/payroll/payslips") && r.url.includes("month=2026-05"),
      ),
    ).toBe(true);
    expect(result.breakup.ok && result.breakup.data?.month).toBe("2026-05");
    expect(dayRequest().searchParams.get("to")).toBe("2026-05-31");
  });

  it("with no ?month= it follows the salary month's slip", async () => {
    serve();
    const result = await load();
    expect(result.breakup.ok && result.breakup.data?.month).toBe("2026-11");
  });

  it("a picked month beyond the salary month with no slip hides the breakup", async () => {
    serve();
    expect(await load("?month=2026-12")).toMatchObject({ breakup: { ok: true, data: null } });
  });
});
