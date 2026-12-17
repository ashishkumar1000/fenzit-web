import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import type { LoaderFunctionArgs } from "react-router";
import { adminMeLoader } from "./adminMeLoader";
import { settle } from "./slice";
import { ApiError } from "../../services/api";
import { readSession, writeSession } from "../../services/session";
import {
  clearApiBase,
  installFetchMock,
  jsonResponse,
  restoreFetchMock,
  setRespond,
  useApiBase,
} from "../../testing/fetchMock";

const employee = {
  id: "u-emp",
  role: "employee",
  name: "Priya Nair",
  platformAdmin: false,
  email: "priya@example.com",
  countryCode: "+91",
  phoneNumber: "9876543210",
  employeeCode: "E-12",
  status: "active",
  canCreateJobs: true,
  jobApprovalRequired: true,
};

function monthPayload(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    from: "2026-12-01",
    to: "2026-12-16",
    summary: {
      daysWorked: 9,
      halfDays: 1,
      lateCount: 0,
      leave: 1,
      weeklyOffs: 2,
      holidays: 0,
      workedOnHoliday: 0,
      absent: 0,
      checkoutMissing: 0,
    },
    weeklyOffs: [7],
    upcomingHolidays: [{ holidayDate: "2026-12-25", holidayName: "Christmas" }],
    ...overrides,
  };
}

function summaryPayload(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    officeId: "office-1",
    officeName: "HQ",
    startTime: null,
    endTime: null,
    lateCutOffMinutes: null,
    weeklyOffDays: [7],
    officeLatitude: null,
    officeLongitude: null,
    officeRadius: null,
    today: {
      date: "2026-12-16",
      isWeeklyOff: false,
      isHoliday: false,
      holidayName: null,
      isWorkingDay: true,
      leaveState: null,
      leavePart: null,
    },
    todayRecord: null,
    ...overrides,
  };
}

function respondDefault(url: string): Response {
  if (url.endsWith("/users/me")) return jsonResponse(employee);
  if (url.includes("/attendance/me/monthly")) return jsonResponse(monthPayload());
  if (url.includes("/attendance/me/leave")) {
    return jsonResponse({ data: [], nextCursor: null, hasMore: false });
  }
  if (url.endsWith("/attendance/me/summary")) {
    return jsonResponse({
      officeName: null,
      startTime: null,
      endTime: null,
      lateCutOffMinutes: null,
      weeklyOffDays: [],
      officeLatitude: null,
      officeLongitude: null,
      officeRadius: null,
      today: null,
      todayRecord: null,
    });
  }
  throw new TypeError(`offline in tests: ${url}`);
}

function loaderArgs(): LoaderFunctionArgs {
  return {
    request: new Request("https://console.test/admin/me"),
    params: {},
  } as unknown as LoaderFunctionArgs;
}

beforeAll(() => useApiBase());
afterAll(() => clearApiBase());

beforeEach(() => {
  installFetchMock();
  setRespond(respondDefault);
  writeSession({ token: "tok-1", name: "Priya" });
});

afterEach(() => {
  restoreFetchMock();
  window.localStorage.clear();
});

describe("adminMeLoader: 403 is a slice failure, 401 ends the session", () => {
  it("keeps a 403 ATTENDANCE_NOT_TRACKED on monthly as an honest slice failure", async () => {
    setRespond((url) => {
      if (url.includes("/attendance/me/monthly")) {
        return jsonResponse({ error_code: "ATTENDANCE_NOT_TRACKED" }, 403);
      }
      return respondDefault(url);
    });

    const data = await adminMeLoader(loaderArgs());

    expect(data.state).toBe("ok");
    if (data.state !== "ok") return;
    expect(data.month).toEqual({ ok: false, failure: { kind: "not_tracked" } });
    expect(data.summary.ok).toBe(true);
    expect(data.leave.ok).toBe(true);
    expect(readSession()?.token).toBe("tok-1");
  });

  it("keeps a 403 APP_MODULE_DISABLED on summary as disabled without logout", async () => {
    setRespond((url) => {
      if (url.endsWith("/attendance/me/summary")) {
        return jsonResponse({ error_code: "APP_MODULE_DISABLED" }, 403);
      }
      return respondDefault(url);
    });

    const data = await adminMeLoader(loaderArgs());

    expect(data.state).toBe("ok");
    if (data.state !== "ok") return;
    expect(data.summary).toEqual({ ok: false, failure: { kind: "disabled" } });
    expect(readSession()?.token).toBe("tok-1");
  });

  it("settles any other 403 as forbidden, without clearing the session", async () => {
    setRespond((url) => {
      if (url.includes("/attendance/me/leave")) {
        return jsonResponse({ error_code: "FORBIDDEN" }, 403);
      }
      return respondDefault(url);
    });

    const data = await adminMeLoader(loaderArgs());

    expect(data.state).toBe("ok");
    if (data.state !== "ok") return;
    expect(data.leave).toEqual({ ok: false, failure: { kind: "forbidden" } });
    expect(readSession()?.token).toBe("tok-1");
  });

  it("still clears the session and redirects to /login on a 401", async () => {
    setRespond((url) => {
      if (url.includes("/attendance/me/monthly")) {
        return jsonResponse({ error_code: "UNAUTHORIZED" }, 401);
      }
      return respondDefault(url);
    });

    let thrown: unknown;
    try {
      await adminMeLoader(loaderArgs());
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(Response);
    expect((thrown as Response).headers.get("Location")).toBe("/login");
    expect(readSession()).toBeNull();
  });

  it("marks 500 and malformed 200 slices unavailable, never 'not tracked'", async () => {
    setRespond((url) => {
      if (url.endsWith("/users/me")) return jsonResponse(employee);
      if (url.includes("/attendance/me/monthly")) return jsonResponse({}, 200);
      if (url.includes("/attendance/me/leave")) return jsonResponse({}, 500);
      if (url.endsWith("/attendance/me/summary")) return jsonResponse({}, 500);
      return respondDefault(url);
    });

    const data = await adminMeLoader(loaderArgs());

    expect(data.state).toBe("ok");
    if (data.state !== "ok") return;
    expect(data.summary).toEqual({ ok: false, failure: { kind: "unavailable" } });
    expect(data.month).toEqual({ ok: false, failure: { kind: "unavailable" } });
    expect(data.leave).toEqual({ ok: false, failure: { kind: "unavailable" } });
    expect(readSession()?.token).toBe("tok-1");
  });

  it("rejects a monthly 200 missing upcomingHolidays instead of rendering undefined", async () => {
    setRespond((url) => {
      if (url.includes("/attendance/me/monthly")) {
        const body = monthPayload();
        delete body.upcomingHolidays;
        return jsonResponse(body);
      }
      return respondDefault(url);
    });

    const data = await adminMeLoader(loaderArgs());

    expect(data.state).toBe("ok");
    if (data.state !== "ok") return;
    expect(data.month).toEqual({ ok: false, failure: { kind: "unavailable" } });
  });

  it("rejects partial monthly summaries and malformed holiday entries", async () => {
    const base = monthPayload();
    const payloads = [
      { ...base, summary: { daysWorked: 3 } },
      { ...base, from: "" },
      { ...base, upcomingHolidays: [{}] },
      { ...base, upcomingHolidays: [null] },
      { ...base, upcomingHolidays: [{ holidayDate: "2026-12-25" }] },
      { ...base, upcomingHolidays: [{ holidayDate: "2026-12-25", holidayName: "" }] },
    ];
    for (const payload of payloads) {
      setRespond((url) => {
        if (url.includes("/attendance/me/monthly")) return jsonResponse(payload);
        return respondDefault(url);
      });
      const data = await adminMeLoader(loaderArgs());
      expect(data.state).toBe("ok");
      if (data.state !== "ok") return;
      expect(data.month).toEqual({ ok: false, failure: { kind: "unavailable" } });
      expect(data.summary.ok).toBe(true);
    }
  });

  it("rejects an empty or partial summary 200", async () => {
    for (const payload of [{}, { daysWorked: 3 }]) {
      setRespond((url) => {
        if (url.endsWith("/attendance/me/summary")) return jsonResponse(payload);
        return respondDefault(url);
      });
      const data = await adminMeLoader(loaderArgs());
      expect(data.state).toBe("ok");
      if (data.state !== "ok") return;
      expect(data.summary).toEqual({ ok: false, failure: { kind: "unavailable" } });
      expect(data.month.ok).toBe(true);
    }
  });

  it("accepts a no-rule day summary with lateMinutes null and isLate false", async () => {
    const records = [
      {
        checkinAt: "2026-12-16T10:22:00+05:30",
        checkoutAt: null,
        lateMinutes: null,
        isLate: false,
        workedMinutes: null,
        earlyCheckout: null,
        earlyCheckoutMinutes: null,
      },
      {
        checkinAt: "2026-12-16T10:22:00+05:30",
        checkoutAt: "2026-12-16T18:05:00+05:30",
        lateMinutes: null,
        isLate: false,
        workedMinutes: 463,
        earlyCheckout: false,
        earlyCheckoutMinutes: null,
      },
    ];
    for (const todayRecord of records) {
      setRespond((url) => {
        if (url.endsWith("/attendance/me/summary")) {
          return jsonResponse(summaryPayload({ todayRecord }));
        }
        return respondDefault(url);
      });
      const data = await adminMeLoader(loaderArgs());
      expect(data.state).toBe("ok");
      if (data.state !== "ok") return;
      expect(data.summary.ok).toBe(true);
      if (data.summary.ok) {
        expect(data.summary.data.todayRecord?.lateMinutes).toBeNull();
        expect(data.summary.data.todayRecord?.isLate).toBe(false);
      }
      expect(data.month.ok).toBe(true);
      expect(data.leave.ok).toBe(true);
    }
  });

  it("accepts a late record with valid lateMinutes and isLate true", async () => {
    const todayRecord = {
      checkinAt: "2026-12-16T10:22:00+05:30",
      checkoutAt: null,
      lateMinutes: 37,
      isLate: true,
      workedMinutes: null,
      earlyCheckout: null,
      earlyCheckoutMinutes: null,
    };
    setRespond((url) => {
      if (url.endsWith("/attendance/me/summary"))
        return jsonResponse(summaryPayload({ todayRecord }));
      return respondDefault(url);
    });
    const data = await adminMeLoader(loaderArgs());

    expect(data.state).toBe("ok");
    if (data.state !== "ok") return;
    expect(data.summary.ok).toBe(true);
    if (data.summary.ok) {
      expect(data.summary.data.todayRecord?.lateMinutes).toBe(37);
      expect(data.summary.data.todayRecord?.isLate).toBe(true);
    }
  });

  it("rejects an inconsistent isLate true record with lateMinutes null", async () => {
    setRespond((url) => {
      if (url.endsWith("/attendance/me/summary")) {
        return jsonResponse(
          summaryPayload({
            todayRecord: {
              checkinAt: "2026-12-16T10:22:00+05:30",
              checkoutAt: null,
              lateMinutes: null,
              isLate: true,
              workedMinutes: null,
              earlyCheckout: null,
              earlyCheckoutMinutes: null,
            },
          }),
        );
      }
      return respondDefault(url);
    });
    const data = await adminMeLoader(loaderArgs());

    expect(data.state).toBe("ok");
    if (data.state !== "ok") return;
    expect(data.summary).toEqual({ ok: false, failure: { kind: "unavailable" } });
  });

  it("rejects malformed leave rows", async () => {
    setRespond((url) => {
      if (url.includes("/attendance/me/leave")) {
        return jsonResponse({ data: [null], nextCursor: null, hasMore: false });
      }
      return respondDefault(url);
    });
    const data = await adminMeLoader(loaderArgs());

    expect(data.state).toBe("ok");
    if (data.state !== "ok") return;
    expect(data.leave).toEqual({ ok: false, failure: { kind: "unavailable" } });
  });

  it("settles a network failure (no response) as unavailable without clearing the session", async () => {
    setRespond((url) => {
      if (url.includes("/attendance/me/monthly")) throw new TypeError("network down");
      return respondDefault(url);
    });
    const data = await adminMeLoader(loaderArgs());

    expect(data.state).toBe("ok");
    if (data.state !== "ok") return;
    expect(data.month).toEqual({ ok: false, failure: { kind: "unavailable" } });
    expect(data.summary.ok).toBe(true);
    expect(readSession()?.token).toBe("tok-1");
  });

  it("passes the real holiday payload through unchanged", async () => {
    const data = await adminMeLoader(loaderArgs());

    expect(data.state).toBe("ok");
    if (data.state !== "ok" || !data.month.ok) return;
    expect(data.month.data.upcomingHolidays).toEqual([
      { holidayDate: "2026-12-25", holidayName: "Christmas" },
    ]);
  });
});

describe("adminMeLoader: malformed payload boundaries", () => {
  function omit(row: Record<string, unknown>, key: string): Record<string, unknown> {
    const copy = { ...row };
    delete copy[key];
    return copy;
  }

  const validLeaveRow = {
    id: "l-1",
    employeeId: "u-emp",
    startDate: "2026-12-10",
    endDate: "2026-12-11",
    part: "full_day",
    status: "approved",
    workingDays: 2,
    totalDays: 2,
  };

  const leaveRowCases: Array<[string, unknown]> = [
    ["missing startDate", omit(validLeaveRow, "startDate")],
    ["empty startDate", { ...validLeaveRow, startDate: "" }],
    ["missing endDate", omit(validLeaveRow, "endDate")],
    ["empty endDate", { ...validLeaveRow, endDate: " " }],
    ["missing part", omit(validLeaveRow, "part")],
    ["empty part", { ...validLeaveRow, part: "" }],
    ["missing status", omit(validLeaveRow, "status")],
    ["empty status", { ...validLeaveRow, status: "" }],
    ["string workingDays", { ...validLeaveRow, workingDays: "2" }],
    ["null workingDays", { ...validLeaveRow, workingDays: null }],
    ["missing workingDays", omit(validLeaveRow, "workingDays")],
    ["string totalDays", { ...validLeaveRow, totalDays: "2" }],
    ["null totalDays", { ...validLeaveRow, totalDays: null }],
    ["missing totalDays", omit(validLeaveRow, "totalDays")],
    ["array row", []],
  ];

  it.each(leaveRowCases)(
    "rejects a leave row with %s while summary and month stay ok",
    async (_name, row) => {
      setRespond((url) => {
        if (url.includes("/attendance/me/leave")) {
          return jsonResponse({ data: [row], nextCursor: null, hasMore: false });
        }
        return respondDefault(url);
      });

      const data = await adminMeLoader(loaderArgs());

      expect(data.state).toBe("ok");
      if (data.state !== "ok") return;
      expect(data.leave).toEqual({ ok: false, failure: { kind: "unavailable" } });
      expect(data.summary.ok).toBe(true);
      expect(data.month.ok).toBe(true);
      expect(readSession()?.token).toBe("tok-1");
    },
  );

  const baseMonth = monthPayload();
  const baseMonthSummary = baseMonth.summary as Record<string, unknown>;
  const monthCases: Array<[string, Record<string, unknown>]> = [
    ["weeklyOffs null", monthPayload({ weeklyOffs: null })],
    ["weeklyOffs object", monthPayload({ weeklyOffs: {} })],
    ["weeklyOffs with non-number", monthPayload({ weeklyOffs: [7, "Sun"] })],
    ["empty to", monthPayload({ to: "" })],
    ["missing to", omit(baseMonth, "to")],
    ["missing summary count", monthPayload({ summary: omit(baseMonthSummary, "daysWorked") })],
  ];

  it.each(monthCases)(
    "rejects a monthly payload with %s while summary and leave stay ok",
    async (_name, payload) => {
      setRespond((url) => {
        if (url.includes("/attendance/me/monthly")) return jsonResponse(payload);
        return respondDefault(url);
      });

      const data = await adminMeLoader(loaderArgs());

      expect(data.state).toBe("ok");
      if (data.state !== "ok") return;
      expect(data.month).toEqual({ ok: false, failure: { kind: "unavailable" } });
      expect(data.summary.ok).toBe(true);
      expect(data.leave.ok).toBe(true);
    },
  );

  const baseSummary = summaryPayload();
  const baseToday = baseSummary.today as Record<string, unknown>;
  const baseRecord = {
    checkinAt: "2026-12-16T10:22:00+05:30",
    checkoutAt: null,
    lateMinutes: null,
    isLate: false,
    workedMinutes: null,
    earlyCheckout: null,
    earlyCheckoutMinutes: null,
  };
  const summaryCases: Array<[string, Record<string, unknown>]> = [
    [
      "todayRecord isLate non-boolean",
      summaryPayload({ todayRecord: { ...baseRecord, isLate: "yes" } }),
    ],
    [
      "todayRecord checkinAt non-string",
      summaryPayload({ todayRecord: { ...baseRecord, checkinAt: 5 } }),
    ],
    [
      "todayRecord lateMinutes non-number",
      summaryPayload({ todayRecord: { ...baseRecord, lateMinutes: "0" } }),
    ],
    ["today isHoliday non-boolean", summaryPayload({ today: { ...baseToday, isHoliday: "no" } })],
    [
      "today isWeeklyOff non-boolean",
      summaryPayload({ today: { ...baseToday, isWeeklyOff: "no" } }),
    ],
    [
      "today isWorkingDay non-boolean",
      summaryPayload({ today: { ...baseToday, isWorkingDay: 1 } }),
    ],
  ];

  it.each(summaryCases)(
    "rejects a summary payload with %s while month and leave stay ok",
    async (_name, payload) => {
      setRespond((url) => {
        if (url.endsWith("/attendance/me/summary")) return jsonResponse(payload);
        return respondDefault(url);
      });

      const data = await adminMeLoader(loaderArgs());

      expect(data.state).toBe("ok");
      if (data.state !== "ok") return;
      expect(data.summary).toEqual({ ok: false, failure: { kind: "unavailable" } });
      expect(data.month.ok).toBe(true);
      expect(data.leave.ok).toBe(true);
    },
  );

  it("accepts a record with lateMinutes 0 and isLate false", async () => {
    setRespond((url) => {
      if (url.endsWith("/attendance/me/summary")) {
        return jsonResponse(
          summaryPayload({ todayRecord: { ...baseRecord, lateMinutes: 0, isLate: false } }),
        );
      }
      return respondDefault(url);
    });

    const data = await adminMeLoader(loaderArgs());

    expect(data.state).toBe("ok");
    if (data.state !== "ok") return;
    expect(data.summary.ok).toBe(true);
    if (data.summary.ok) {
      expect(data.summary.data.todayRecord?.lateMinutes).toBe(0);
      expect(data.summary.data.todayRecord?.isLate).toBe(false);
    }
  });

  it("accepts empty weekly-off lists on both the summary and the month", async () => {
    setRespond((url) => {
      if (url.endsWith("/attendance/me/summary")) {
        return jsonResponse(summaryPayload({ weeklyOffDays: [] }));
      }
      if (url.includes("/attendance/me/monthly")) {
        return jsonResponse(monthPayload({ weeklyOffs: [] }));
      }
      return respondDefault(url);
    });

    const data = await adminMeLoader(loaderArgs());

    expect(data.state).toBe("ok");
    if (data.state !== "ok") return;
    expect(data.summary.ok).toBe(true);
    if (data.summary.ok) expect(data.summary.data.weeklyOffDays).toEqual([]);
    expect(data.month.ok).toBe(true);
    if (data.month.ok) expect(data.month.data.weeklyOffs).toEqual([]);
  });
});

describe("settle: keep403 opt-in preserves the default session policy", () => {
  it("re-throws a 403 by default", async () => {
    await expect(
      settle(async () => {
        throw new ApiError(403, "x", "APP_MODULE_DISABLED");
      }),
    ).rejects.toBeInstanceOf(ApiError);
  });

  it("settles a 403 when keep403 is on", async () => {
    const result = await settle(
      async () => {
        throw new ApiError(403, "x", "ATTENDANCE_NOT_TRACKED");
      },
      { keep403: true },
    );
    expect(result).toEqual({ ok: false, failure: { kind: "not_tracked" } });
  });

  it("still re-throws a 401 even when keep403 is on", async () => {
    await expect(
      settle(
        async () => {
          throw new ApiError(401, "x", "UNAUTHORIZED");
        },
        { keep403: true },
      ),
    ).rejects.toBeInstanceOf(ApiError);
  });

  it("settles a network ApiError(0) as unavailable when keep403 is on", async () => {
    const result = await settle(
      async () => {
        throw new ApiError(0, "network down");
      },
      { keep403: true },
    );
    expect(result).toEqual({ ok: false, failure: { kind: "unavailable" } });
  });
});
