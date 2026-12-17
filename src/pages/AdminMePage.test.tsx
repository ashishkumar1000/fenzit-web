import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, spyOn } from "bun:test";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { routes } from "../app/routes";
import type { MeData } from "../features/admin/adminMeLoader";
import { AdminMePage } from "./AdminMePage";
import { readSession, writeSession } from "../services/session";
import {
  clearApiBase,
  installFetchMock,
  jsonResponse,
  restoreFetchMock,
  setRespond,
  useApiBase,
} from "../testing/fetchMock";

// The employee's Me section after the job panels moved to the shared jobs
// page: Me keeps the profile, the attendance facts, the month summary and
// leave — and shows no job card at all, even the "My jobs" table. Every
// endpoint answers by URL, statelessly.

beforeAll(() => {
  useApiBase();
});

afterAll(() => {
  clearApiBase();
});

beforeEach(() => {
  installFetchMock();
  setRespond(respondDefault);
});

function respondDefault(url: string): Response {
  if (url.endsWith("/users/me")) {
    return jsonResponse({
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
    });
  }
  if (url.includes("/attendance/me/monthly")) {
    return jsonResponse({
      from: "2026-11-01",
      to: "2026-11-14",
      summary: {
        daysWorked: 9,
        halfDays: 1,
        lateCount: 0,
        leave: 1,
        weeklyOffs: 2,
        holidays: 1,
        workedOnHoliday: 0,
        absent: 0,
        checkoutMissing: 0,
      },
      weeklyOffs: [7],
      upcomingHolidays: [],
    });
  }
  if (url.includes("/attendance/me/leave")) return page([]);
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

afterEach(() => {
  restoreFetchMock();
  window.localStorage.clear();
  window.sessionStorage.clear();
  cleanup();
});

function page(data: unknown[], hasMore = false): Response {
  return jsonResponse({ data, nextCursor: hasMore ? "c-next" : null, hasMore });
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

function renderMe(entry = "/admin/me"): void {
  const router = createMemoryRouter(routes, { initialEntries: [entry] });
  render(<RouterProvider router={router} />);
}

async function card(name: string): Promise<HTMLElement> {
  // The loader resolves after the first paint, so the heading is awaited.
  const heading = await screen.findByRole("heading", { name });
  const section = heading.closest("section");
  if (section === null) throw new Error(`no card titled ${name}`);
  return section;
}

describe("AdminMePage: what stays on Me after the job panels moved", () => {
  it("renders the profile, the attendance facts, the month and my leave", async () => {
    writeSession({ token: "tok-1", name: "Priya" });
    renderMe();
    await card("Attendance");
    // The name shows on the identity card (the sidebar chip repeats it).
    expect(screen.getAllByText("Priya Nair").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("This month")).toBeInTheDocument();
    await card("My leave");
    expect(screen.getAllByText("No leave requests.").length).toBe(1);
  });

  it("shows no job panel at all — they live on the Jobs tab now", async () => {
    writeSession({ token: "tok-1", name: "Priya" });
    renderMe();
    await card("My leave");
    expect(screen.queryByText("New job")).toBeNull();
    expect(screen.queryByText("Waiting for approval")).toBeNull();
    expect(screen.queryByText("My job activity")).toBeNull();
    expect(screen.queryByText("My rejected jobs")).toBeNull();
    expect(screen.queryByText("My jobs")).toBeNull();
  });

  it("shows failed month and leave cards with Retry when a 200 carries no body", async () => {
    // An empty 200 is an error, not an empty month: the profile and the
    // attendance facts stay, and the hollow sections say they failed rather
    // than silently disappearing or being drawn from undefined.
    setRespond((url) => {
      if (url.includes("/attendance/me/monthly") || url.includes("/attendance/me/leave")) {
        return jsonResponse({});
      }
      return respondDefault(url);
    });
    writeSession({ token: "tok-1", name: "Priya" });
    renderMe();
    expect((await screen.findAllByText("Priya Nair")).length).toBeGreaterThanOrEqual(1);
    expect((await screen.findAllByText("Attendance")).length).toBeGreaterThanOrEqual(1);
    const monthCard = await card("This month");
    expect(within(monthCard).getByRole("alert")).toHaveTextContent("This month could not load.");
    expect(within(monthCard).getByRole("button", { name: "Retry" })).toBeEnabled();
    const leaveCard = await card("My leave");
    expect(within(leaveCard).getByRole("alert")).toHaveTextContent("Your leave could not load.");
    expect(within(leaveCard).getByRole("button", { name: "Retry" })).toBeEnabled();
  });

  it("shows a per-card alert and Retry for 500s instead of misdiagnosing them as disabled", async () => {
    // The layout's /users/me keeps working so the section itself mounts;
    // every slice fails on its own and each card says it could not load.
    setRespond((url) => (url.endsWith("/users/me") ? respondDefault(url) : jsonResponse({}, 500)));
    writeSession({ token: "tok-1", name: "Priya" });
    renderMe();
    const attendance = await card("Attendance");
    expect(within(attendance).getByRole("alert")).toHaveTextContent("Attendance could not load.");
    expect(within(attendance).getByRole("button", { name: "Retry" })).toBeEnabled();
    const month = await card("This month");
    expect(within(month).getByRole("alert")).toHaveTextContent("This month could not load.");
    expect(within(month).getByRole("button", { name: "Retry" })).toBeEnabled();
    const leave = await card("My leave");
    expect(within(leave).getByRole("alert")).toHaveTextContent("Your leave could not load.");
    expect(within(leave).getByRole("button", { name: "Retry" })).toBeEnabled();
    expect(screen.queryByText(/may not be enabled/)).toBeNull();
    expect(screen.getAllByText("Priya Nair").length).toBeGreaterThanOrEqual(1);
  });

  it("fails the attendance card with Retry on an empty or partial summary 200", async () => {
    for (const payload of [{}, { daysWorked: 3 }]) {
      setRespond((url) => {
        if (url.endsWith("/attendance/me/summary")) return jsonResponse(payload);
        return respondDefault(url);
      });
      writeSession({ token: "tok-1", name: "Priya" });
      renderMe();
      const attendance = await card("Attendance");
      expect(within(attendance).getByRole("alert")).toHaveTextContent("Attendance could not load.");
      expect(within(attendance).getByRole("button", { name: "Retry" })).toBeEnabled();
      expect(attendance.textContent).not.toContain("NaN");
      expect(attendance.textContent).not.toContain("undefined");
      expect(within(await card("This month")).queryByRole("alert")).toBeNull();
      cleanup();
    }
  });

  it("fails the month card with Retry on a partial summary or malformed holiday entry", async () => {
    const base = {
      from: "2026-11-01",
      to: "2026-11-14",
      summary: {
        daysWorked: 9,
        halfDays: 1,
        lateCount: 0,
        leave: 1,
        weeklyOffs: 2,
        holidays: 1,
        workedOnHoliday: 0,
        absent: 0,
        checkoutMissing: 0,
      },
      weeklyOffs: [7],
      upcomingHolidays: [] as unknown[],
    };
    const payloads = [
      { ...base, summary: { daysWorked: 3 } },
      { ...base, upcomingHolidays: [{}] },
      { ...base, upcomingHolidays: [null] },
      { ...base, upcomingHolidays: [{ holidayDate: "2026-12-25" }] },
      { ...base, upcomingHolidays: [{ holidayDate: "2026-12-25", holidayName: "" }] },
      {
        ...base,
        upcomingHolidays: [{ holidayDate: "2026-12-25", holidayName: "Christmas" }, null],
      },
    ];
    for (const payload of payloads) {
      setRespond((url) => {
        if (url.includes("/attendance/me/monthly")) return jsonResponse(payload);
        return respondDefault(url);
      });
      writeSession({ token: "tok-1", name: "Priya" });
      renderMe();
      const monthCard = await card("This month");
      expect(within(monthCard).getByRole("alert")).toHaveTextContent("This month could not load.");
      expect(within(monthCard).getByRole("button", { name: "Retry" })).toBeEnabled();
      expect(monthCard.textContent).not.toContain("undefined");
      expect(monthCard.textContent).not.toContain("NaN");
      cleanup();
    }
  });

  it("fails the leave card with Retry when a row is malformed", async () => {
    setRespond((url) => {
      if (url.includes("/attendance/me/leave")) return page([null]);
      return respondDefault(url);
    });
    writeSession({ token: "tok-1", name: "Priya" });
    renderMe();
    const leaveCard = await card("My leave");
    expect(within(leaveCard).getByRole("alert")).toHaveTextContent("Your leave could not load.");
    expect(within(leaveCard).getByRole("button", { name: "Retry" })).toBeEnabled();
    expect(leaveCard.textContent).not.toContain("undefined");
  });

  it("fails the leave card with Retry when a leave row is missing a required field", async () => {
    setRespond((url) => {
      if (url.includes("/attendance/me/leave")) {
        return page([
          {
            id: "l-1",
            employeeId: "u-emp",
            startDate: "2026-12-10",
            endDate: "2026-12-11",
            part: "full_day",
            status: "approved",
            workingDays: 2,
          },
        ]);
      }
      return respondDefault(url);
    });
    writeSession({ token: "tok-1", name: "Priya" });
    renderMe();
    const leaveCard = await card("My leave");
    expect(within(leaveCard).getByRole("alert")).toHaveTextContent("Your leave could not load.");
    expect(within(leaveCard).getByRole("button", { name: "Retry" })).toBeEnabled();
    expect(leaveCard.textContent).not.toContain("undefined");
    expect(leaveCard.textContent).not.toContain("NaN");
  });

  it("renders attendance facts for a no-rule day record with lateMinutes null, isLate false", async () => {
    setRespond((url) => {
      if (url.endsWith("/attendance/me/summary")) {
        return jsonResponse(
          summaryPayload({
            todayRecord: {
              checkinAt: "2026-12-16T10:22:00+05:30",
              checkoutAt: "2026-12-16T18:05:00+05:30",
              lateMinutes: null,
              isLate: false,
              workedMinutes: 463,
              earlyCheckout: false,
              earlyCheckoutMinutes: null,
            },
          }),
        );
      }
      return respondDefault(url);
    });
    writeSession({ token: "tok-1", name: "Priya" });
    renderMe();
    const attendance = await card("Attendance");
    expect(within(attendance).queryByRole("alert")).toBeNull();
    expect(within(attendance).getByText("working day")).toBeInTheDocument();
    expect(within(attendance).getByText("Check-in")).toBeInTheDocument();
    expect(within(attendance).getByText("Check-out")).toBeInTheDocument();
    expect(within(attendance).getByText("463 min")).toBeInTheDocument();
    expect(within(attendance).queryByText("Late by")).toBeNull();
    expect(attendance.textContent).not.toContain("null");
    expect(attendance.textContent).not.toContain("NaN");
    expect(attendance.textContent).not.toContain("undefined");
  });

  it("renders the late minutes for a late record with isLate true", async () => {
    setRespond((url) => {
      if (url.endsWith("/attendance/me/summary")) {
        return jsonResponse(
          summaryPayload({
            startTime: "10:00",
            endTime: "18:00",
            lateCutOffMinutes: 15,
            todayRecord: {
              checkinAt: "2026-12-16T10:22:00+05:30",
              checkoutAt: null,
              lateMinutes: 37,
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
    writeSession({ token: "tok-1", name: "Priya" });
    renderMe();
    const attendance = await card("Attendance");
    expect(within(attendance).queryByRole("alert")).toBeNull();
    expect(within(attendance).getByText("Late by")).toBeInTheDocument();
    expect(within(attendance).getByText("37 min")).toBeInTheDocument();
  });

  it("renders the real holiday payload with readable pills and unique keys", async () => {
    setRespond((url) => {
      if (url.includes("/attendance/me/monthly")) {
        return jsonResponse({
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
          upcomingHolidays: [
            { holidayDate: "2026-12-25", holidayName: "Christmas" },
            { holidayDate: "2027-01-01", holidayName: "New Year" },
          ],
        });
      }
      return respondDefault(url);
    });
    const consoleError = spyOn(console, "error").mockImplementation(() => undefined);
    try {
      writeSession({ token: "tok-1", name: "Priya" });
      renderMe();
      const monthCard = await card("This month");
      expect(within(monthCard).getByText("25 Dec 2026 · Christmas")).toBeInTheDocument();
      expect(within(monthCard).getByText("1 Jan 2027 · New Year")).toBeInTheDocument();
      expect(monthCard.textContent).not.toContain("undefined");
      expect(within(monthCard).getByText("Holidays so far")).toBeInTheDocument();
      expect(within(monthCard).getByText("Upcoming holidays")).toBeInTheDocument();
      // React 19's actual warnings: missing-key and duplicate-key.
      const keyWarning = /Each child in a list should have a unique "key" prop|same key/i;
      const keyWarnings = consoleError.mock.calls.filter((args) =>
        args.some((arg) => keyWarning.test(String(arg))),
      );
      expect(keyWarnings).toEqual([]);
    } finally {
      consoleError.mockRestore();
    }
  });

  it("settles a 403 slice as a message without clearing the session", async () => {
    setRespond((url) => {
      if (url.includes("/attendance/me/summary")) {
        return jsonResponse({ error_code: "APP_MODULE_DISABLED" }, 403);
      }
      if (url.includes("/attendance/me/monthly")) {
        return jsonResponse({ error_code: "ATTENDANCE_NOT_TRACKED" }, 403);
      }
      if (url.includes("/attendance/me/leave")) {
        return jsonResponse({ error_code: "FORBIDDEN" }, 403);
      }
      return respondDefault(url);
    });
    writeSession({ token: "tok-1", name: "Priya" });
    renderMe();
    const attendance = await card("Attendance");
    expect(within(attendance).getByRole("alert")).toHaveTextContent(
      "This section is turned off by your company.",
    );
    const month = await card("This month");
    expect(within(month).getByRole("alert")).toHaveTextContent(
      "Attendance is not active for you yet.",
    );
    const leave = await card("My leave");
    expect(within(leave).getByRole("alert")).toHaveTextContent(
      "You do not have permission to see this.",
    );
    expect(readSession()?.token).toBe("tok-1");
  });
});

// The failure card is a whole-page state: when /users/me itself fails, every
// slice is gone, so the page offers one message and one way out, drawn as a
// calm scene of the phone not opening yet. Rendered from the page alone so the
// branch is reachable without the shell's own access check.
const failed: MeData = { state: "failed" };

const restored: MeData = {
  state: "ok",
  me: {
    name: "Priya Nair",
    email: null,
    countryCode: "+91",
    phoneNumber: "9876543210",
    employeeCode: null,
    role: "member",
    status: "active",
  },
  summary: {
    ok: true,
    data: {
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
    },
  },
  month: { ok: false },
  leave: { ok: false },
};

function renderPage(loader: () => MeData | Promise<MeData>) {
  const router = createMemoryRouter(
    [
      {
        path: "/admin/me",
        Component: AdminMePage,
        loader,
        // The route has a loader, so react-router wants a stand-in for the
        // first beat; these tests never assert on it.
        HydrateFallback: () => null,
      },
    ],
    { initialEntries: ["/admin/me"] },
  );
  return render(<RouterProvider router={router} />);
}

describe("AdminMePage: the whole-page failure card", () => {
  it("keeps the message and its retry, and draws one silent scene", async () => {
    const { container } = renderPage(() => failed);
    expect(await screen.findByRole("alert")).toHaveTextContent("Your data could not load.");
    expect(screen.getByRole("button", { name: "Retry" })).toBeEnabled();
    // The scene is decoration: no role, no text, nothing to announce.
    const art = container.querySelector("svg");
    expect(art).not.toBeNull();
    expect(art).toHaveAttribute("aria-hidden", "true");
    expect(art?.textContent).toBe("");
    expect(screen.queryByRole("img")).toBeNull();
  });

  it("says it is retrying, keeps focus on Retry, then lands on the heading that came back", async () => {
    let resolveRetry: ((data: MeData) => void) | null = null;
    let reads = 0;
    renderPage(() => {
      reads += 1;
      if (reads === 1) return failed;
      return new Promise<MeData>((resolve) => {
        resolveRetry = resolve;
      });
    });

    const retry = await screen.findByRole("button", { name: "Retry" });
    retry.focus();
    fireEvent.click(retry);

    const retrying = await screen.findByRole("button", { name: "Retrying…" });
    // Unlike native disabled, the guarded button keeps keyboard focus during
    // the request and ignores a second press.
    expect(document.activeElement).toBe(retrying);
    expect(screen.getByText("Retrying…", { selector: '[role="status"]' })).toBeInTheDocument();
    expect(retrying.closest('[aria-busy="true"]')).not.toBeNull();
    fireEvent.click(retrying);
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(reads).toBe(2);
    expect(resolveRetry).not.toBeNull();
    // The answer lands after the response: flush the router update inside act.
    const settle = resolveRetry as ((data: MeData) => void) | null;
    await act(async () => {
      settle?.(restored);
    });

    const heading = await screen.findByRole("heading", { name: "Priya Nair" });
    expect(screen.queryByText("Your data could not load.")).toBeNull();
    await waitFor(() => {
      expect(document.activeElement).toBe(heading);
    });
  });

  it("keeps focus in the failure card when the retry fails again", async () => {
    let reads = 0;
    renderPage(() => {
      reads += 1;
      return failed;
    });

    fireEvent.click(await screen.findByRole("button", { name: "Retry" }));
    await waitFor(() => expect(reads).toBeGreaterThanOrEqual(2));

    // The retry replaced the card with the same failure: a keyboard user must
    // hear the outcome, not land on the body in silence.
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("Your data could not load.");
    await waitFor(() => {
      expect(document.activeElement).toBe(alert);
    });
    expect(screen.getByRole("button", { name: "Retry" })).toBeEnabled();
  });

  it("keeps focus during a slice retry, then lands on that card's alert if it fails again", async () => {
    const monthFailed: MeData = {
      ...restored,
      month: { ok: false, failure: { kind: "unavailable" } },
      leave: { ok: true, data: [] },
    };
    let resolveRetry: ((data: MeData) => void) | null = null;
    let reads = 0;
    renderPage(() => {
      reads += 1;
      if (reads === 1) return monthFailed;
      return new Promise<MeData>((resolve) => {
        resolveRetry = resolve;
      });
    });

    const monthCard = await card("This month");
    const retry = within(monthCard).getByRole("button", { name: "Retry" });
    retry.focus();
    fireEvent.click(retry);

    const retrying = await screen.findByRole("button", { name: "Retrying…" });
    expect(document.activeElement).toBe(retrying);
    expect(retrying.closest('[aria-busy="true"]')).not.toBeNull();
    fireEvent.click(retrying);
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(reads).toBe(2);
    await act(async () => {
      (resolveRetry as ((data: MeData) => void) | null)?.({
        ...monthFailed,
        month: { ok: false, failure: { kind: "unavailable" } },
      });
    });

    const settledCard = await card("This month");
    await waitFor(() => {
      expect(within(settledCard).getByRole("button", { name: "Retry" })).toBeEnabled();
    });
    const alert = within(settledCard).getByRole("alert");
    expect(alert).toHaveTextContent("This month could not load.");
    await waitFor(() => {
      expect(document.activeElement).toBe(alert);
    });
    expect(within(settledCard).getByRole("button", { name: "Retry" })).toBeEnabled();
  });

  it("refetches a failed slice on Retry and moves focus to the card that came back", async () => {
    const monthFailed: MeData = {
      ...restored,
      month: { ok: false, failure: { kind: "unavailable" } },
    };
    const monthOk: MeData = {
      ...restored,
      month: {
        ok: true,
        data: {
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
        },
      },
    };
    let reads = 0;
    renderPage(() => {
      reads += 1;
      return reads === 1 ? monthFailed : monthOk;
    });

    const monthCard = await card("This month");
    expect(within(monthCard).getByRole("alert")).toHaveTextContent("This month could not load.");
    fireEvent.click(within(monthCard).getByRole("button", { name: "Retry" }));

    expect(await screen.findByText("25 Dec 2026 · Christmas")).toBeInTheDocument();
    const focused = await screen.findByRole("group", { name: "This month" });
    await waitFor(
      () => {
        expect(document.activeElement).toBe(focused);
      },
      { timeout: 3000 },
    );
    expect(focused.textContent).toContain("Days worked");
  });

  it("refetches a failed leave slice on Retry and focuses the named leave region", async () => {
    const leaveFailed: MeData = {
      ...restored,
      leave: { ok: false, failure: { kind: "unavailable" } },
    };
    const leaveOk: MeData = { ...restored, leave: { ok: true, data: [] } };
    let reads = 0;
    renderPage(() => {
      reads += 1;
      return reads === 1 ? leaveFailed : leaveOk;
    });

    const leaveCard = await card("My leave");
    expect(within(leaveCard).getByRole("alert")).toHaveTextContent("Your leave could not load.");
    fireEvent.click(within(leaveCard).getByRole("button", { name: "Retry" }));

    expect(await screen.findByText("No leave requests.")).toBeInTheDocument();
    const focused = await screen.findByRole("group", { name: "My leave" });
    await waitFor(
      () => {
        expect(document.activeElement).toBe(focused);
      },
      { timeout: 3000 },
    );
    expect(focused.textContent).toContain("No leave requests.");
  });

  it("refetches a failed attendance slice on Retry and focuses the named attendance region", async () => {
    const summaryFailed: MeData = {
      ...restored,
      summary: { ok: false, failure: { kind: "unavailable" } },
    };
    let reads = 0;
    renderPage(() => {
      reads += 1;
      return reads === 1 ? summaryFailed : restored;
    });

    const attendanceCard = await card("Attendance");
    expect(within(attendanceCard).getByRole("alert")).toHaveTextContent(
      "Attendance could not load.",
    );
    fireEvent.click(within(attendanceCard).getByRole("button", { name: "Retry" }));

    const focused = await screen.findByRole("group", { name: "Attendance" });
    await waitFor(
      () => {
        expect(document.activeElement).toBe(focused);
      },
      { timeout: 3000 },
    );
    const settledCard = await card("Attendance");
    expect(within(settledCard).queryByRole("alert")).toBeNull();
    expect(settledCard.textContent).toContain("Weekly off");
    expect(settledCard.textContent).toContain("none");
  });
});
