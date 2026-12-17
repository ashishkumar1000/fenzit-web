import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import {
  adminHolidayAction,
  adminHolidayScheduleLoader,
  adminHolidayUploadLoader,
  adminHolidaysLoader,
} from "./holidayLoaders";
import { clearSession, readSession, writeSession } from "../../services/session";
import {
  clearApiBase,
  installFetchMock,
  jsonResponse,
  restoreFetchMock,
  sentRequests,
  setRespond,
  useApiBase,
} from "../../testing/fetchMock";

/**
 * The holidays section's failure, abort and refusal edges: a dead overview
 * fails the page, an aborted navigation is rethrown rather than shown as a
 * failure card, an expired sign-in on the inspector still lands on /login,
 * and the action maps missing ids, malformed dates, server errors and
 * authority refusals without ever reaching the wrong endpoint.
 */

beforeAll(() => {
  useApiBase();
});

afterAll(() => {
  clearApiBase();
});

beforeEach(() => {
  installFetchMock();
  writeSession({ token: "t-holidays", name: "Beta Yela" });
  setRespond(respondDefault);
});

afterEach(() => {
  restoreFetchMock();
  clearSession();
  window.localStorage.clear();
});

function holidayRow(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: "h-1",
    date: "2026-11-28",
    name: "Dummy Holiday 1",
    description: null,
    scope: "all",
    officeIds: [],
    employeesOff: 94,
    ...overrides,
  };
}

function overviewPayload(): Record<string, unknown> {
  return {
    year: "2026",
    holidays: [holidayRow()],
    offices: [{ officeId: "o-1", name: "Head Office", staffCount: 12 }],
    unassignedCount: 2,
    weeklyOffDefaults: [{ valid: "[2026-10-01,)", days: [7] }],
  };
}

function impactPayload(): Record<string, unknown> {
  return {
    date: "2026-11-28",
    holiday: holidayRow(),
    affectedEmployees: [],
    approvedLeaveCount: 0,
    trackedCount: 12,
    perOffice: [{ officeId: "o-1", name: "Head Office", staffCount: 12, closed: true }],
    unassignedCount: 2,
  };
}

function respondDefault(url: string): Response {
  if (url.endsWith("/users/me")) {
    return jsonResponse({ id: "u-own", role: "company_admin", name: "Beta Yela" });
  }
  if (url.includes("/attendance/holidays/overview")) return jsonResponse(overviewPayload());
  if (url.includes("/attendance/holidays/impact")) return jsonResponse(impactPayload());
  if (url.endsWith("/attendance/holidays")) return jsonResponse([holidayRow()]);
  if (url.includes("/attendance/holidays/")) return jsonResponse(holidayRow());
  throw new TypeError(`offline in tests: ${url}`);
}

type LoaderArgs = Parameters<typeof adminHolidaysLoader>[0];
type ActionArgs = Parameters<typeof adminHolidayAction>[0];

function loaderArgs(path: string, init: RequestInit = {}): LoaderArgs {
  return {
    request: new Request(`https://console.test${path}`, init),
    params: {},
  } as unknown as LoaderArgs;
}

function actionForm(fields: Record<string, string | string[]>): ActionArgs {
  const form = new FormData();
  for (const [name, value] of Object.entries(fields)) {
    if (Array.isArray(value)) for (const one of value) form.append(name, one);
    else form.append(name, value);
  }
  return {
    request: new Request("https://console.test/admin/company/holidays", {
      method: "POST",
      body: form,
    }),
    params: {},
  } as unknown as ActionArgs;
}

function callsTo(fragment: string): number {
  return sentRequests().filter((r) => r.url.includes(fragment)).length;
}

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

describe("holiday loaders: dead, aborted and expired reads", () => {
  it("a dead overview fails the schedule page instead of showing an empty schedule", async () => {
    setRespond((url) =>
      url.includes("/attendance/holidays/overview")
        ? jsonResponse({ message: "boom" }, 500)
        : respondDefault(url),
    );
    const data = await adminHolidayScheduleLoader(loaderArgs("/admin/company/holidays/schedule"));
    expect(data).toEqual({ state: "failed" });
  });

  it("an already-aborted navigation is rethrown by every holidays loader, with no fetch", async () => {
    const signal = AbortSignal.abort();
    for (const run of [
      () => adminHolidaysLoader(loaderArgs("/admin/company/holidays", { signal })),
      () => adminHolidayScheduleLoader(loaderArgs("/admin/company/holidays/schedule", { signal })),
      () => adminHolidayUploadLoader(loaderArgs("/admin/company/holidays/upload", { signal })),
    ]) {
      await expect(run()).rejects.toMatchObject({ name: "AbortError" });
    }
    expect(sentRequests()).toHaveLength(0);
  });

  it("a 401 on the inspector impact still ends at /login and clears the session", async () => {
    setRespond((url) =>
      url.includes("/attendance/holidays/impact")
        ? jsonResponse({ error_code: "UNAUTHORIZED" }, 401)
        : respondDefault(url),
    );
    await expectRedirect(
      adminHolidayScheduleLoader(loaderArgs("/admin/company/holidays/schedule?inspect=2026-11-28")),
      "/login",
    );
    expect(readSession()).toBeNull();
    expect(callsTo("/attendance/holidays/impact")).toBe(1);
  });
});

describe("adminHolidayAction: refusal and failure mapping", () => {
  it("update without an id never patches anything and asks the owner to refresh", async () => {
    const result = await adminHolidayAction(
      actionForm({ intent: "update", name: "Renamed", date: "2026-11-28" }),
    );
    expect(result).toEqual({
      kind: "update",
      state: "error",
      message: "This holiday could not be found. Refresh and try again.",
    });
    expect(sentRequests().some((r) => r.method === "PATCH")).toBe(false);
  });

  it("a malformed date is refused before the backend is called", async () => {
    const result = await adminHolidayAction(
      actionForm({ intent: "update", id: "h-1", name: "Renamed", date: "25-12-2026" }),
    );
    expect(result).toEqual({
      kind: "update",
      state: "error",
      message: "Please enter the holiday's name and date.",
    });
    expect(sentRequests().some((r) => r.method === "PATCH")).toBe(false);
  });

  it("maps a server failure to the shared retry sentence and keeps the intent kind", async () => {
    setRespond((url) =>
      url.endsWith("/attendance/holidays")
        ? jsonResponse({ message: "boom" }, 500)
        : respondDefault(url),
    );
    const result = await adminHolidayAction(
      actionForm({ intent: "create", name: "Founder's Day", date: "2026-12-02" }),
    );
    expect(result).toEqual({
      kind: "create",
      state: "error",
      message: "Something went wrong. Please try again in a few moments.",
    });
  });

  it("passes a 403 authority refusal's plain sentence through without signing out", async () => {
    setRespond((url) =>
      url.endsWith("/attendance/holidays/h-1")
        ? jsonResponse({ message: "Only the owner can change the holiday calendar." }, 403)
        : respondDefault(url),
    );
    const result = await adminHolidayAction(actionForm({ intent: "remove", id: "h-1" }));
    expect(result).toEqual({
      kind: "remove",
      state: "error",
      message: "Only the owner can change the holiday calendar.",
    });
    expect(readSession()).not.toBeNull();
  });

  it("an expired session on a save lands on /login and clears the session", async () => {
    setRespond((url) =>
      url.endsWith("/users/me")
        ? jsonResponse({ error_code: "UNAUTHORIZED" }, 401)
        : respondDefault(url),
    );
    await expectRedirect(
      adminHolidayAction(actionForm({ intent: "create", name: "X", date: "2026-12-02" })),
      "/login",
    );
    expect(readSession()).toBeNull();
  });
});
