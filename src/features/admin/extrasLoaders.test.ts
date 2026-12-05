import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { loadExtrasTab, type ExtrasTabData } from "./extrasLoaders";
import type { OffCycleLineView } from "./extrasApi";
import type { MemberRow } from "./companyApi";
import {
  clearApiBase,
  installFetchMock,
  jsonResponse,
  restoreFetchMock,
  sentRequests,
  setRespond,
  useApiBase,
} from "../../testing/fetchMock";

// The Extra Payments tab's loader (28-13): the BE's salary month is the
// default, `?month=` only when well-formed, `?employee=` only for an
// employee of this company who is active or parked, and one failing read
// never blanks the tab.

const SALARY_MONTH = "2026-11";

const member = (over: Partial<MemberRow>): MemberRow =>
  ({
    userId: "u-1",
    membershipId: "m-1",
    name: "Asha",
    role: "employee",
    status: "active",
    ...over,
  }) as MemberRow;

const line = (over: Partial<OffCycleLineView>): OffCycleLineView => ({
  id: "l-1",
  membershipId: "m-1",
  employeeName: "Asha",
  employeeUserId: "u-1",
  month: SALARY_MONTH,
  label: "Diwali bonus",
  amount: 1000,
  tag: "bonus",
  status: "staged",
  acknowledged: false,
  repeatGroupId: null,
  repeatSummary: null,
  employeeLeftOn: null,
  recoveredAmount: null,
  createdAt: "2026-11-01T00:00:00Z",
  updatedAt: "2026-11-01T00:00:00Z",
  ...over,
});

const world = {
  current: null as unknown,
  currentFails: false,
  months: {} as Record<string, unknown | "fail">,
  lines: [] as OffCycleLineView[],
  linesFail: false,
  members: [] as MemberRow[],
  membersFail: false,
};

const status = (over: Record<string, unknown> = {}) => ({
  month: SALARY_MONTH,
  runnableMonth: SALARY_MONTH,
  locked: false,
  ...over,
});

function respond(url: string): Response {
  const { pathname } = new URL(url);
  const fail = () => jsonResponse({ error_code: "INTERNAL_ERROR", message: "boom" }, 500);
  if (pathname.endsWith("/payroll/months/current")) {
    return world.currentFails ? fail() : jsonResponse(world.current);
  }
  const month = /\/payroll\/months\/([\d-]+)$/.exec(pathname);
  if (month !== null) {
    const answer = world.months[month[1]];
    return answer === "fail" ? fail() : jsonResponse(answer ?? status({ month: month[1] }));
  }
  if (pathname.endsWith("/payroll/off-cycle-lines")) {
    return world.linesFail ? fail() : jsonResponse(world.lines);
  }
  if (pathname.endsWith("/members")) {
    return world.membersFail ? fail() : jsonResponse(world.members);
  }
  return jsonResponse({});
}

const req = (search = "") =>
  new Request(`https://api.test.example/admin/company/payroll?tab=extras${search}`);

async function load(search = ""): Promise<ExtrasTabData> {
  const result = await loadExtrasTab(req(search), "tok");
  if (result.state !== "ok") throw new Error("expected an ok tab");
  return result;
}

const linesReads = () =>
  sentRequests().filter((r) => new URL(r.url).pathname.endsWith("/payroll/off-cycle-lines"));

beforeAll(() => useApiBase());
afterAll(() => clearApiBase());

beforeEach(() => {
  installFetchMock();
  world.current = status();
  world.currentFails = false;
  world.months = {};
  world.lines = [];
  world.linesFail = false;
  world.members = [member({})];
  world.membersFail = false;
  setRespond(respond);
});

afterEach(() => restoreFetchMock());

describe("loadExtrasTab: which month", () => {
  it("shows the BE's salary month by default", async () => {
    const data = await load();
    expect(data.month).toBe(SALARY_MONTH);
    expect(data.salaryMonth).toBe(SALARY_MONTH);
  });

  it("shows another well-formed month and reads that month's lines", async () => {
    const data = await load("&month=2026-10");
    expect(data.month).toBe("2026-10");
    expect(data.salaryMonth).toBe(SALARY_MONTH);
    expect(new URL(linesReads()[0].url).searchParams.get("month")).toBe("2026-10");
  });

  it.each([
    "",
    "2026-13",
    "2026-00",
    "2026-1",
    "26-11",
    "2026-11-01",
    "abc",
    "2026/11",
    " 2026-11",
  ])("falls back silently to the salary month for a malformed month (%p)", async (bad) => {
    const data = await load(`&month=${encodeURIComponent(bad)}`);
    expect(data.month).toBe(SALARY_MONTH);
  });

  it("fails the tab when the salary-month read fails (never a guessed month)", async () => {
    world.currentFails = true;
    expect(await loadExtrasTab(req(), "tok")).toEqual({
      state: "failed",
      tab: "extras",
    });
  });

  it("fails the tab when the BE's salary month is itself malformed", async () => {
    world.current = status({ runnableMonth: "soon" });
    expect(await loadExtrasTab(req(), "tok")).toEqual({
      state: "failed",
      tab: "extras",
    });
  });
});

describe("loadExtrasTab: locked month", () => {
  it("reuses the salary-month status without a second read", async () => {
    world.current = status({ locked: true });
    const data = await load();
    expect(data.monthLocked).toBe(true);
    const reads = sentRequests().filter((r) => /\/payroll\/months\/2026-11$/.test(r.url));
    expect(reads).toHaveLength(0);
  });

  it("reads another month's own lock", async () => {
    world.months["2026-10"] = status({ month: "2026-10", locked: true });
    expect((await load("&month=2026-10")).monthLocked).toBe(true);
  });

  it("reads an unreadable month status as unlocked (the BE refuses)", async () => {
    world.months["2026-10"] = "fail";
    const data = await load("&month=2026-10");
    expect(data.monthLocked).toBe(false);
    expect(data.lines.ok).toBe(true);
  });
});

describe("loadExtrasTab: ?employee= filter", () => {
  beforeEach(() => {
    world.members = [
      member({ userId: "u-1", membershipId: "m-1" }),
      member({
        userId: "u-2",
        membershipId: "m-2",
        name: "Ben",
        status: "deactivated",
      }),
      member({ userId: "u-3", membershipId: "m-3", status: "removed" }),
      member({ userId: "u-4", membershipId: "m-4", status: "invited" }),
      member({ userId: "u-5", membershipId: "m-5", role: "company_admin" }),
    ];
    world.lines = [
      line({ id: "a", membershipId: "m-1" }),
      line({ id: "b", membershipId: "m-2", employeeUserId: null }),
      line({ id: "c", membershipId: "m-1", label: "Other" }),
    ];
  });

  it("shows everyone's lines and no filter without the parameter", async () => {
    const data = await load();
    expect(data.filter).toBeNull();
    expect(data.employeeNotFound).toBe(false);
    expect(data.lines).toEqual({ ok: true, data: world.lines });
  });

  it("filters to the employee but keeps the whole month in allLines", async () => {
    const data = await load("&employee=u-1");
    expect(data.filter?.membershipId).toBe("m-1");
    expect(data.lines.ok && data.lines.data.map((l) => l.id)).toEqual(["a", "c"]);
    expect(data.allLines.map((l) => l.id)).toEqual(["a", "b", "c"]);
    expect(data.employeeNotFound).toBe(false);
  });

  it("filters on the membership id when the line's employeeUserId is null", async () => {
    const data = await load("&employee=u-2");
    expect(data.lines.ok && data.lines.data.map((l) => l.id)).toEqual(["b"]);
  });

  it("allows a parked (deactivated) employee", async () => {
    expect((await load("&employee=u-2")).filter?.userId).toBe("u-2");
  });

  it.each([
    ["unknown", "u-999"],
    ["removed", "u-3"],
    ["invited", "u-4"],
    ["another company's user (absent from this company's members)", "u-other-company"],
  ])("flags %s as not found, with no filter and the full list", async (_why, id) => {
    const data = await load(`&employee=${id}`);
    expect(data.filter).toBeNull();
    expect(data.employeeNotFound).toBe(true);
    expect(data.lines.ok && data.lines.data).toHaveLength(3);
  });

  it("accepts a non-owner admin as a filter target (the owner is the only untracked person)", async () => {
    const data = await load("&employee=u-5");
    expect(data.employeeNotFound).toBe(false);
    expect(data.filter?.membershipId).toBe("m-5");
  });

  it("flags the owner as not found: payroll does not track the owner", async () => {
    world.members = [
      ...world.members,
      member({ userId: "u-own", membershipId: "m-own", role: "company_admin", isOwner: true }),
    ];
    const data = await load("&employee=u-own");
    expect(data.filter).toBeNull();
    expect(data.employeeNotFound).toBe(true);
  });

  it("does not accept a membership id in place of the user id", async () => {
    expect((await load("&employee=m-1")).employeeNotFound).toBe(true);
  });

  it("treats an empty employee= as no filter", async () => {
    const data = await load("&employee=");
    expect(data.filter).toBeNull();
    expect(data.employeeNotFound).toBe(false);
  });

  it("shows no lines (not the whole month) for an employee with none", async () => {
    world.lines = [line({ id: "b", membershipId: "m-2" })];
    const data = await load("&employee=u-1");
    expect(data.lines).toEqual({ ok: true, data: [] });
  });
});

describe("loadExtrasTab: partial failures", () => {
  it("renders the lines when the members read fails; the filter cannot resolve", async () => {
    world.membersFail = true;
    world.lines = [line({})];
    const data = await load("&employee=u-1");
    expect(data.members).toEqual({ ok: false });
    expect(data.lines.ok).toBe(true);
    expect(data.allLines).toHaveLength(1);
    expect(data.filter).toBeNull();
  });

  it("keeps the tab alive when the lines read fails", async () => {
    world.linesFail = true;
    const data = await load("&employee=u-1");
    expect(data.lines).toEqual({ ok: false });
    expect(data.allLines).toEqual([]);
    expect(data.members.ok).toBe(true);
  });

  it("reads the month's lines once for the whole company, whatever the filter", async () => {
    await load("&employee=u-1");
    expect(linesReads()).toHaveLength(1);
    expect(new URL(linesReads()[0].url).searchParams.has("membershipId")).toBe(false);
  });

  it("re-throws a dead session instead of showing a degraded tab", async () => {
    setRespond((url) =>
      new URL(url).pathname.endsWith("/members")
        ? jsonResponse({ error_code: "UNAUTHORIZED", message: "no" }, 401)
        : respond(url),
    );
    await expect(loadExtrasTab(req(), "tok")).rejects.toMatchObject({
      status: 401,
    });
  });
});
