import { afterAll, afterEach, beforeAll, beforeEach } from "bun:test";
import { cleanup, render } from "@testing-library/react";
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
  type SentRequest,
} from "./fetchMock";
import { pageOf, row, team, type Row } from "./employeesPageKit";
import type {
  DeductionHeadView,
  EmploymentView,
  PayrollEsiConfigView,
  PayrollEsiDefaultsView,
  PayrollMonthStatusView,
  PayrollPfConfigView,
  PayrollPfExclusionView,
  PayrollSettingsView,
  SalaryComponentView,
  SalaryRevisionReportRow,
  SalaryStructurePreviewView,
  SalaryStructureView,
  TdsConfigView,
} from "../features/admin/payrollViews";
import type {
  AuditEntryView,
  LockView,
  PayrollRunView,
  RunOverrideRowView,
} from "../features/admin/payrollRunApi";
import type { OffCycleLineView } from "../features/admin/extrasApi";
import type { StructureLineInput } from "../features/admin/payrollApi";
import { resetPayrollRunWatcherForTests } from "../features/admin/payrollRunWatcher";
import { resetToastsForTests } from "../components/ui/toastStore";

/**
 * Fixtures and the honest fake for the payroll page tests. Reads answer
 * from `payroll` (tests overwrite fields before rendering); writes are
 * asserted on the wire via `sentTo`. The fake reuses the employees kit's
 * team for the pickers, so a test seeds `team.rows` the same way.
 */

export type ComponentRow = SalaryComponentView;

function component(id: string, name: string, isBasic = false, active = true): SalaryComponentView {
  return {
    id,
    name,
    isBasic,
    active,
    createdAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-01-01T00:00:00Z",
  };
}

function structure(
  effectiveFrom: string,
  lines: SalaryStructureView["lines"],
): SalaryStructureView {
  return {
    effectiveFrom,
    lines,
    createdAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-01-01T00:00:00Z",
  };
}

function employment(userId: string, overrides: Partial<EmploymentView> = {}): EmploymentView {
  return {
    userId,
    employeeCode: `E-${userId}`,
    joinDate: "2026-09-01",
    exitDate: null,
    pan: null,
    dateOfBirth: null,
    fatherName: null,
    motherName: null,
    spouseName: null,
    pfAccountNumber: null,
    uanNumber: null,
    esiNumber: null,
    designation: null,
    department: null,
    bankAccountNumber: null,
    ifscCode: null,
    bankName: null,
    ...overrides,
  };
}

const TDS: TdsConfigView = {
  taxYear: "FY 2026-27",
  regime: "new regime",
  standardDeduction: "75000.00",
  slabs: [
    { upto: 400000, ratePercent: 0 },
    { upto: 800000, ratePercent: 5 },
    { upto: null, ratePercent: 30 },
  ],
  rebate: {
    section: "157",
    threshold: 1200000,
    residentOnly: true,
    description: "up to ₹12,00,000",
  },
  cessRatePercent: 4,
};

const EPOCH = "1970-01-01T00:00:00.000Z";

/** A company on its November salary month, runnable, not locked: the BE's
 *  shape for the runs tab (28-3/28-4). Tests copy it and override fields. */
function defaultMonthStatus(): PayrollMonthStatusView {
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
  };
}

/** The mutable fixture state the fake serves. */
export const payroll = {
  components: [] as SalaryComponentView[],
  structures: {} as Record<string, SalaryStructureView[]>,
  heads: [] as DeductionHeadView[],
  pfRows: [] as PayrollPfConfigView[],
  /** GET /payroll/pf-exclusions — membership ids excluded from PF. */
  pfExcludedMembershipIds: [] as string[],
  /** GET /payroll/pf-exclusions — membership ids with both numbers on file. */
  pfConfiguredMembershipIds: [] as string[],
  /** GET /payroll/pf-exclusions — UAN on file, no PF account number. */
  pfMissingPfAccountMembershipIds: [] as string[],
  /** GET /payroll/pf-exclusions — PF account number on file, no UAN. */
  pfMissingUanMembershipIds: [] as string[],
  /** GET /payroll/pf-exclusions — neither number on file. */
  pfMissingBothMembershipIds: [] as string[],
  pfExclusions: {} as Record<string, PayrollPfExclusionView>,
  /** GET /payroll/run-overrides — the month's statutory overrides. */
  runOverrides: [] as RunOverrideRowView[],
  /** GET /payroll/esi-config — the dated ESI revisions the fake serves. */
  esiRows: [] as PayrollEsiConfigView[],
  /** GET /payroll/esi-config — the government figures the owner starts from. */
  esiDefaults: {
    employeeRate: "0.7500",
    employerRate: "3.2500",
    wageCeiling: "21000.00",
    dailyWageExemption: "176.00",
    wageBase: "basic",
    rounding: "up",
  } as PayrollEsiDefaultsView,
  /** GET /payroll/esi-exclusions — membership ids stopped from ESI. */
  esiExcludedMembershipIds: [] as string[],
  /** GET /payroll/esi-exclusions — membership ids with an ESI number. */
  esiConfiguredMembershipIds: [] as string[],
  /** GET /payroll/esi-exclusions — membership ids with no ESI number. */
  esiMissingEsiNumberMembershipIds: [] as string[],
  esiExclusions: {} as Record<string, { excluded: boolean; updatedAt: string }>,
  tds: TDS,
  /** GET /payroll/settings — one divisor setting for the whole company. */
  settings: {
    divisorConvention: "fixed-26",
    firstSalaryMonth: "2026-10",
    updatedAt: EPOCH,
  } as PayrollSettingsView,
  /** GET /payroll/months/current and GET /payroll/months/:month — the runs
   *  tab reads this one knob for the salary month and a viewed past month. */
  monthStatus: defaultMonthStatus(),
  employment: {} as Record<string, EmploymentView>,
  /** GET /payroll/salary-revisions — the company-wide report's rows for the
   *  requested month (the fake echoes the month it was asked for). */
  revisions: [] as SalaryRevisionReportRow[],
  /** When set, the named endpoint answers with this status + body — refusals
   *  carry the error envelope; a success-shaped entry (e.g. a POST answered
   *  200 with the view it created) carries the view itself. Keyed by
   *  `METHOD <path substring>` so an entry on POST never poisons the GET. */
  refusals: {} as Record<string, { status: number; body: Record<string, unknown> }>,
  /** POST /members/:id/salary-structures/preview — prices the draft it is
   *  handed. Null answers the BE's refusal, so a test that does not care
   *  about the figure never sees a number the fake invented. */
  previewAnswer: null as ((lines: StructureLineInput[]) => SalaryStructurePreviewView) | null,
  runs: {
    /** Newest first, as the BE answers. */
    history: [] as PayrollRunView[],
    /** The month's lock confirmation; null answers 404 (unlocked). */
    lock: null as LockView | null,
    offCycleLines: [] as OffCycleLineView[],
    audit: [] as AuditEntryView[],
  },
};

export function runRow(overrides: Partial<PayrollRunView> & { month: string }): PayrollRunView {
  return {
    id: `run-${overrides.month}`,
    status: "completed",
    summary: {
      month: overrides.month,
      employees: 5,
      payslips: 5,
      totals: {
        netPay: "245300.00",
        grossEarnings: "289150.00",
        totalDeductions: "43850.00",
      },
      skips: [],
      warnings: [],
      offCycle: { staged: 0, applied: 0, orphaned: [] },
      recovery: { outstandingBefore: "0.00", outstandingAfter: "0.00", raisedThisRun: "0.00" },
    },
    errorMessage: null,
    startedAt: "2026-11-25T03:10:00.000Z",
    finishedAt: "2026-11-25T03:12:00.000Z",
    ...overrides,
  };
}

export function offCycleRow(overrides: Partial<OffCycleLineView>): OffCycleLineView {
  return {
    id: "oc-1",
    membershipId: "m-1",
    employeeName: "Asha V",
    employeeUserId: "u-1",
    month: "2026-11",
    label: "Festival bonus",
    amount: 5000,
    tag: "bonus",
    status: "staged",
    acknowledged: false,
    repeatGroupId: null,
    repeatSummary: null,
    employeeLeftOn: null,
    runSkipReason: null,
    recoveredAmount: null,
    createdAt: "2026-11-20T00:00:00Z",
    updatedAt: "2026-11-20T00:00:00Z",
    ...overrides,
  };
}

export const BASIC_ID = "c-basic";
export const HRA_ID = "c-hra";
export const OLD_ID = "c-old";

/** A library shaped like a company mid-setup: Basic + HRA active, one
 *  inactive leftover. */
export function defaultComponents(): SalaryComponentView[] {
  return [
    component(BASIC_ID, "Basic salary", true),
    component(HRA_ID, "House rent allowance"),
    component(OLD_ID, "Old allowance", false, false),
  ];
}

/** The owner (the one untracked person), a non-owner admin and a viewer
 *  (both tracked for pay since 28-20), two employees and an invitee. */
export function defaultTeam(): Row[] {
  const owner = row("u-owner", "Ravi Kumar", "company_admin", "active");
  owner.isOwner = true;
  return [
    owner,
    row("u-admin", "Sunita Rao", "company_admin", "active"),
    row("u-viewer", "Vikas T", "viewer", "active"),
    row("u-a", "Asha V", "employee", "active"),
    row("u-b", "Bunty R", "employee", "active"),
    row("u-m", "Meera Joshi", "employee", "invited"),
  ];
}

function answerGet(path: string, pathname: string, method: string): Response | undefined {
  for (const [needle, refusal] of Object.entries(payroll.refusals)) {
    const [refusalMethod, ...needleParts] = needle.split(" ");
    if (refusalMethod === method && pathname.includes(needleParts.join(" "))) {
      return jsonResponse(refusal.body, refusal.status);
    }
  }
  if (pathname.endsWith("/payroll/components")) return jsonResponse(payroll.components);
  // The structure editor's draft price. This fake does no arithmetic: a test
  // seeds the calculator, so the answer follows the lines the request carried
  // and an unseeded file gets the BE's "cannot be priced" refusal instead of
  // a made-up total.
  if (method === "POST" && /\/members\/[^/]+\/salary-structures\/preview$/.test(pathname)) {
    const sent = sentRequests().at(-1)?.body as { lines?: StructureLineInput[] } | undefined;
    const answer = payroll.previewAnswer?.(sent?.lines ?? []);
    return answer === undefined
      ? jsonResponse(
          { error_code: "VALIDATION_ERROR", message: "This draft cannot be priced." },
          422,
        )
      : jsonResponse(answer);
  }
  if (/\/members\/[^/]+\/salary-structures$/.test(pathname)) {
    const userId = pathname.split("/")[4];
    // The BE 404s a person who is not a member — the loader maps that to
    // "nobody chosen", so the fake must 404 unknown ids too.
    if (!team.rows.some((m) => m.userId === userId)) {
      return jsonResponse({ error_code: "RESOURCE_NOT_FOUND", message: "gone" }, 404);
    }
    return jsonResponse(payroll.structures[userId] ?? []);
  }
  if (pathname.endsWith("/payroll/run-overrides")) {
    const params = new URL(path, "http://localhost").searchParams;
    const asked = params.get("month") ?? payroll.monthStatus.runnableMonth;
    // The dialog's selection check sends a userId and a field; the review
    // list sends neither. Filter like the BE does.
    const userId = params.get("userId");
    const field = params.get("field");
    const overrides = payroll.runOverrides.filter(
      (row) =>
        (userId === null || row.userId === userId) && (field === null || row.field === field),
    );
    return jsonResponse({ month: asked, overrides });
  }
  // Reset: the fake forgets the row, so the follow-up read shows what the
  // owner now sees (the BE deletes it too).
  const cleared = /\/payroll\/employees\/([^/]+)\/run-override$/.exec(pathname);
  if (cleared !== null && method === "DELETE") {
    const params = new URL(path, "http://localhost").searchParams;
    const userId = cleared[1];
    payroll.runOverrides = payroll.runOverrides.filter(
      (row) => !(row.userId === userId && row.field === params.get("field")),
    );
    return jsonResponse({ ok: true });
  }
  if (pathname.endsWith("/payroll/deduction-heads")) return jsonResponse(payroll.heads);
  if (pathname.endsWith("/payroll/pf-config")) return jsonResponse(payroll.pfRows);
  if (pathname.endsWith("/payroll/pf-exclusions")) {
    return jsonResponse({
      membershipIds: payroll.pfExcludedMembershipIds,
      configuredMembershipIds: payroll.pfConfiguredMembershipIds,
      missingPfAccountMembershipIds: payroll.pfMissingPfAccountMembershipIds,
      missingUanMembershipIds: payroll.pfMissingUanMembershipIds,
      missingBothMembershipIds: payroll.pfMissingBothMembershipIds,
    });
  }
  if (/\/payroll\/employees\/[^/]+\/pf-exclusion$/.test(pathname)) {
    const userId = pathname.split("/")[5];
    if (!team.rows.some((m) => m.userId === userId)) {
      return jsonResponse({ error_code: "RESOURCE_NOT_FOUND", message: "gone" }, 404);
    }
    return jsonResponse(payroll.pfExclusions[userId] ?? { excluded: false, updatedAt: EPOCH });
  }
  if (pathname.endsWith("/payroll/esi-config")) {
    return jsonResponse({ rows: payroll.esiRows, defaults: payroll.esiDefaults });
  }
  if (pathname.endsWith("/payroll/esi-exclusions")) {
    return jsonResponse({
      membershipIds: payroll.esiExcludedMembershipIds,
      configuredMembershipIds: payroll.esiConfiguredMembershipIds,
      missingEsiNumberMembershipIds: payroll.esiMissingEsiNumberMembershipIds,
    });
  }
  if (/\/payroll\/employees\/[^/]+\/esi-exclusion$/.test(pathname)) {
    const userId = pathname.split("/")[5];
    if (!team.rows.some((m) => m.userId === userId)) {
      return jsonResponse({ error_code: "RESOURCE_NOT_FOUND", message: "gone" }, 404);
    }
    return jsonResponse(payroll.esiExclusions[userId] ?? { excluded: false, updatedAt: EPOCH });
  }
  if (pathname.endsWith("/payroll/tds-config")) return jsonResponse(payroll.tds);
  if (pathname.endsWith("/payroll/settings")) return jsonResponse(payroll.settings);
  if (pathname.endsWith("/payroll/months/current")) return jsonResponse(payroll.monthStatus);
  if (/\/payroll\/months\/[\d-]+\/lock$/.test(pathname)) {
    return payroll.runs.lock === null
      ? jsonResponse({ error_code: "RESOURCE_NOT_FOUND", message: "not locked" }, 404)
      : jsonResponse(payroll.runs.lock);
  }
  if (/\/payroll\/months\/[\d-]+$/.test(pathname)) {
    return jsonResponse(payroll.monthStatus);
  }
  if (/\/payroll\/runs\/?$/.test(pathname) && method === "GET") {
    return jsonResponse(payroll.runs.history);
  }
  if (/\/payroll\/off-cycle-lines/.test(pathname)) {
    return jsonResponse(payroll.runs.offCycleLines);
  }
  if (/\/payroll\/audit$/.test(pathname)) {
    return jsonResponse(payroll.runs.audit);
  }
  if (pathname.endsWith("/payroll/salary-revisions")) {
    const asked = new URL(path, "http://localhost").searchParams.get("month");
    return jsonResponse({
      month: asked ?? payroll.monthStatus.runnableMonth,
      rows: payroll.revisions,
    });
  }
  if (/\/members\/[^/]+\/employment$/.test(pathname)) {
    const userId = pathname.split("/")[4];
    const row_ = payroll.employment[userId];
    if (row_ === undefined) {
      return jsonResponse({ error_code: "RESOURCE_NOT_FOUND", message: "gone" }, 404);
    }
    if (method === "PATCH") {
      const sent = sentRequests().at(-1)?.body as Record<string, unknown> | undefined;
      const next = { ...row_ } as Record<string, unknown>;
      for (const [key, value] of Object.entries(sent ?? {})) {
        if (key === "userId") continue;
        next[key] = value === null ? null : String(value);
      }
      payroll.employment[userId] = next as unknown as EmploymentView;
      return jsonResponse(next);
    }
    return jsonResponse(row_);
  }
  void path;
  return undefined;
}

/** The payroll fake: the employees reads (the dialog tests live on the
 *  Employees page), then the payroll reads. Writes are not served — a test
 *  that saves asserts the wire and seeds whatever the follow-up read
 *  should show. */
export function payrollStandard(url: string): Response {
  const parsed = new URL(url, "http://localhost");
  const pathname = parsed.pathname;
  if (pathname.endsWith("/users/me")) {
    return jsonResponse({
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
    });
  }
  if (pathname.endsWith("/members/page")) {
    return jsonResponse(pageOf(parsed.searchParams, team.rows));
  }
  if (pathname.endsWith("/members")) {
    return jsonResponse(team.rows);
  }
  // The employee profile's member record — the employment dialog's entry
  // page since the team table's Employment column retired (2026-11-28).
  const memberRecord = /\/members\/([^/]+)$/.exec(pathname);
  if (memberRecord !== null) {
    const refused = payroll.refusals[`GET ${pathname}`];
    if (refused !== undefined) return jsonResponse(refused.body, refused.status);
    const found = team.rows.find((m) => m.userId === memberRecord[1]);
    if (found === undefined) return jsonResponse({}, 404);
    return jsonResponse({
      ...found,
      // The seeded row's email is the truth — forcing null here would make
      // a seeded-email assertion fail misleadingly (review 2026-11-28).
      email: found.email ?? null,
      avatarUrl: null,
      skills: [],
    });
  }
  const answered = answerGet(url, pathname, method(url));
  if (answered !== undefined) return answered;
  return jsonResponse([]);
}

/** The recorded method of the request the fake is answering — the recorder
 *  pushes before responding, so the last entry is the live one. */
function method(url: string): string {
  const sent = sentRequests().filter((r) => r.url === url);
  return sent[sent.length - 1]?.method ?? "GET";
}

export function renderPayrollAt(path: string): ReturnType<typeof createMemoryRouter> {
  writeSession({ token: "tok-1", name: "Ravi" });
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(<RouterProvider router={router} />);
  return router;
}

export function sentTo(pathSuffix: string): SentRequest[] {
  return sentRequests().filter((request) => request.url.includes(pathSuffix));
}

export function lastSent(pathSuffix: string, method?: string): SentRequest {
  const matched = sentTo(pathSuffix).filter((r) => (method ? r.method === method : true));
  const last = matched[matched.length - 1];
  if (last === undefined) throw new Error(`no ${method ?? "any"} request to ${pathSuffix}`);
  return last;
}

/** Registers the shared setup and teardown for a payroll test file. */
export function setUpPayrollPageTests(): void {
  beforeAll(() => useApiBase());
  afterAll(() => clearApiBase());
  beforeEach(() => {
    installFetchMock();
    payroll.components = defaultComponents();
    payroll.structures = {};
    payroll.heads = [];
    payroll.pfRows = [];
    payroll.pfExcludedMembershipIds = [];
    payroll.pfConfiguredMembershipIds = [];
    payroll.pfMissingPfAccountMembershipIds = [];
    payroll.pfMissingUanMembershipIds = [];
    payroll.pfMissingBothMembershipIds = [];
    payroll.pfExclusions = {};
    payroll.runOverrides = [];
    payroll.esiRows = [];
    payroll.esiDefaults = {
      employeeRate: "0.7500",
      employerRate: "3.2500",
      wageCeiling: "21000.00",
      dailyWageExemption: "176.00",
      wageBase: "basic",
      rounding: "up",
    };
    payroll.esiExcludedMembershipIds = [];
    payroll.esiConfiguredMembershipIds = [];
    payroll.esiMissingEsiNumberMembershipIds = [];
    payroll.esiExclusions = {};
    payroll.tds = TDS;
    payroll.settings = {
      divisorConvention: "fixed-26",
      firstSalaryMonth: "2026-10",
      updatedAt: EPOCH,
    };
    payroll.employment = { "u-a": employment("u-a") };
    payroll.refusals = {};
    payroll.previewAnswer = null;
    payroll.revisions = [];
    payroll.monthStatus = defaultMonthStatus();
    payroll.runs = {
      history: [],
      lock: null,
      offCycleLines: [],
      audit: [],
    };
    team.rows = defaultTeam();
    setRespond(payrollStandard);
    // Module state the page mounts own: the run watcher starts real timers
    // for in-flight runs, and the toast layer keeps its stack between tests.
    resetPayrollRunWatcherForTests();
    resetToastsForTests();
  });
  afterEach(() => {
    restoreFetchMock();
    window.localStorage.clear();
    cleanup();
    resetPayrollRunWatcherForTests();
    resetToastsForTests();
  });
}

export { component as payrollComponent, employment as employmentRow, structure as structureRow };
