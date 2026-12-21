import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { routes } from "../app/routes";
import { writeSession } from "../services/session";
import { istToday } from "../features/admin/format";
import {
  clearApiBase,
  installFetchMock,
  jsonResponse,
  restoreFetchMock,
  sentRequests,
  setRespond,
  useApiBase,
} from "../testing/fetchMock";

// The attendance page's two tabs (2026-11-14 restructure, console redesign
// 2026-11-20): the running month's table on the first tab, the attendance
// report PDF on the second — each tab fetching only its own data, a dead
// slice degrading to its own retry line, and a hand-typed address landing on
// the right tab. The month tab's chips, office filter, sort and pager are the
// browser's work over the one roster the loader fetched — a filter change is
// an address, not a refetch.

beforeAll(() => {
  useApiBase();
});

afterAll(() => {
  clearApiBase();
});

let monthlyFails: boolean;
let historyFails: boolean;
let reportFileFails: boolean;

beforeEach(() => {
  monthlyFails = false;
  historyFails = false;
  reportFileFails = false;
  installFetchMock();
  setRespond(respondDefault);
});

afterEach(() => {
  restoreFetchMock();
  window.localStorage.clear();
  cleanup();
});

function respondDefault(url: string): Response {
  if (url.endsWith("/users/me")) {
    return jsonResponse({
      id: "u-owner",
      role: "company_admin",
      name: "Ravi Kumar",
      platformAdmin: false,
      // Story 28-5 — the real owner; a second admin reads "Admin".
      isOwner: true,
    });
  }
  if (url.includes("/attendance/monthly")) {
    if (monthlyFails) return jsonResponse({}, 500);
    return jsonResponse({
      from: "2026-11-01",
      to: "2026-11-14",
      employees: [
        {
          employeeId: "u-1",
          employeeName: "Priya Nair",
          officeName: "Andheri",
          summary: {
            daysWorked: 9,
            halfDays: 1,
            lateCount: 2,
            leave: 1,
            weeklyOffs: 2,
            holidays: 1,
            workedOnHoliday: 0,
            absent: 3,
            checkoutMissing: 0,
          },
        },
        {
          employeeId: "u-2",
          employeeName: "Amit Sharma",
          officeName: "Andheri",
          summary: {
            daysWorked: 14,
            halfDays: 0,
            lateCount: 0,
            leave: 0,
            weeklyOffs: 2,
            holidays: 1,
            workedOnHoliday: 0,
            absent: 0,
            checkoutMissing: 1,
          },
        },
        {
          employeeId: "u-3",
          employeeName: "Divya Bhat",
          officeName: null,
          summary: {
            daysWorked: 12,
            halfDays: 2,
            lateCount: 0,
            leave: 0,
            weeklyOffs: 2,
            holidays: 1,
            workedOnHoliday: 0,
            absent: 1,
            checkoutMissing: 0,
          },
        },
      ],
    });
  }
  if (url.includes("/reports?reportType=")) {
    if (historyFails) return jsonResponse({}, 500);
    return jsonResponse({ data: [], nextCursor: null, hasMore: false });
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
  // The report card's own flow: queue, poll, then fetch the file. The file
  // leg is the one the card must be honest about.
  if (url.endsWith("/api/v1/reports")) return jsonResponse({ id: "r-1" });
  if (url.endsWith("/api/v1/reports/r-1"))
    return jsonResponse({
      id: "r-1",
      status: "ready",
      file: { url: "https://files.test/r-1.pdf", filename: "r-1.pdf" },
    });
  if (url.startsWith("https://files.test/")) {
    return reportFileFails ? jsonResponse({ error: "gone" }, 404) : new Response("pdf-bytes");
  }
  throw new TypeError(`offline in tests: ${url}`);
}

function renderAttendance(entry = "/admin/company/attendance"): void {
  writeSession({ token: "tok-1", name: "Ravi" });
  const router = createMemoryRouter(routes, { initialEntries: [entry] });
  render(<RouterProvider router={router} />);
}

async function card(name: string): Promise<HTMLElement> {
  const heading = await screen.findByRole("heading", { name });
  const section = heading.closest("section");
  if (section === null) throw new Error(`no card titled ${name}`);
  return section;
}

describe("AdminAttendancePage: the month tab", () => {
  it("lists each employee's summary under the server's range", async () => {
    renderAttendance();
    const month = await card("Attendance this month");
    expect(within(month).getByRole("table", { name: "Attendance table" })).toBeInTheDocument();
    const priya = within(month).getByText("Priya Nair").closest("tr");
    if (priya === null) throw new Error("no row for Priya");
    // The name opens the employee's profile (owner request, 2026-11-28) —
    // pinned so the navigation cannot silently revert to plain text.
    const nameLink = within(priya!).getByRole("link", { name: "Priya Nair" });
    expect(nameLink).toHaveAttribute("href", "/admin/company/employees/u-1");
    expect(within(priya).getByText("Andheri")).toBeInTheDocument();
    // The range in the meta is the server's answer, not a local guess.
    expect(within(month).getByText(/1 Nov .*– .*14 Nov/)).toBeInTheDocument();
    // Absence is the one graded status — it carries the status styling.
    expect(within(priya).getByText("3")).toBeInTheDocument();
  });

  it("shows the employee's avatar when the monthly row carries one, else initials", async () => {
    setRespond((url) => {
      if (url.includes("/attendance/monthly")) {
        return jsonResponse({
          from: "2026-11-01",
          to: "2026-11-14",
          employees: [
            {
              employeeId: "u-1",
              employeeName: "Priya Nair",
              avatarUrl: "https://img.test/priya.jpg",
              officeName: "Andheri",
              summary: {
                daysWorked: 9,
                halfDays: 1,
                lateCount: 2,
                leave: 1,
                weeklyOffs: 2,
                holidays: 1,
                workedOnHoliday: 0,
                absent: 3,
                checkoutMissing: 0,
              },
            },
            {
              employeeId: "u-2",
              employeeName: "Amit Sharma",
              avatarUrl: null,
              officeName: "Andheri",
              summary: {
                daysWorked: 14,
                halfDays: 0,
                lateCount: 0,
                leave: 0,
                weeklyOffs: 2,
                holidays: 1,
                workedOnHoliday: 0,
                absent: 0,
                checkoutMissing: 0,
              },
            },
          ],
        });
      }
      return respondDefault(url);
    });
    renderAttendance();
    const month = await card("Attendance this month");
    const priya = within(month).getByText("Priya Nair").closest("tr") as HTMLElement;
    expect(priya.querySelector("img")?.getAttribute("src")).toBe("https://img.test/priya.jpg");
    const amit = within(month).getByText("Amit Sharma").closest("tr") as HTMLElement;
    expect(amit.querySelector("img")).toBeNull();
    expect(amit.textContent).toContain("AS");
  });

  it("sends the running month's window, not a hand-made range", async () => {
    renderAttendance();
    await card("Attendance this month");
    const call = sentRequests().find((r) => r.url.includes("/attendance/monthly"));
    const query = new URL(call?.url ?? "").searchParams;
    expect(query.get("from")).toBe(`${istToday().slice(0, 7)}-01`);
    expect(query.get("to")).toBe(istToday());
  });

  it("names a filter that matches nobody, and counts the whole roster first", async () => {
    renderAttendance("/admin/company/attendance?office=Nowhere");
    const month = await card("Attendance this month");
    expect(
      within(month).getByText(
        "No employees match these filters. Try changing them or clearing them.",
      ),
    ).toBeInTheDocument();
    expect(within(month).getByRole("heading", { name: "Nothing matched" })).toBeInTheDocument();
    expect(within(month).queryByText(/No employees tracked yet/)).toBeNull();
    // The page clamps out-of-range pages, so the copy must not warn about one.
    expect(within(month).queryByText(/past the last one/)).toBeNull();
  });

  it("fails loudly with a retry, keeping the tab strip", async () => {
    monthlyFails = true;
    renderAttendance();
    expect(await screen.findByText(/This page could not load/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "This month" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Report" })).toBeInTheDocument();
  });
});

describe("AdminAttendancePage: the report tab", () => {
  it("shows the report card with its window pickers and download, no month table", async () => {
    renderAttendance("/admin/company/attendance?tab=report");
    const report = await card("Attendance report");
    expect(within(report).getByRole("button", { name: "Download Report" })).toBeInTheDocument();
    expect(
      within(report).getByText(/A PDF showing attendance for all offices/),
    ).toBeInTheDocument();
    expect(
      within(report).getByRole("heading", { level: 2, name: "Attendance report" }),
    ).toBeInTheDocument();
    expect(
      within(report).getByRole("heading", { level: 3, name: "Previous Attendance Reports" }),
    ).toBeInTheDocument();
    // The report card's history title is an h3 beneath its h2 — no skipped level.
    const levels = screen.getAllByRole("heading").map((h) => Number(h.tagName.slice(1)));
    for (let i = 1; i < levels.length; i++) {
      expect(levels[i] - levels[i - 1]).toBeLessThanOrEqual(1);
    }
    expect(screen.queryByText("Priya Nair")).toBeNull();
    // A tab the user never opened costs nothing.
    expect(sentRequests().some((r) => r.url.includes("/attendance/monthly"))).toBe(false);
  });

  it("loads office and enrolled-employee pickers and sends the chosen scope", async () => {
    const realCreate = URL.createObjectURL;
    const realRevoke = URL.revokeObjectURL;
    URL.createObjectURL = () => "blob:report";
    URL.revokeObjectURL = () => {};
    try {
      renderAttendance("/admin/company/attendance?tab=report");
      const report = await card("Attendance report");
      await waitFor(() => {
        expect(within(report).getByRole("button", { name: /Offices/ })).toBeInTheDocument();
      });
      expect(within(report).getByRole("button", { name: /Employees/ })).toBeInTheDocument();

      fireEvent.click(within(report).getByRole("button", { name: /Offices/ }));
      fireEvent.click(within(report).getByRole("button", { name: /Andheri/ }));
      fireEvent.click(within(report).getByRole("button", { name: "Done" }));

      fireEvent.click(within(report).getByRole("button", { name: /Employees/ }));
      expect(within(report).queryByText("Not Enrolled")).toBeNull();
      fireEvent.click(within(report).getByRole("button", { name: /Priya Nair/ }));
      fireEvent.click(within(report).getByRole("button", { name: "Done" }));

      fireEvent.click(within(report).getByRole("button", { name: "Download Report" }));
      await screen.findByText(/Report downloaded successfully/, {}, { timeout: 6000 });
      const queued = sentRequests().find(
        (r) => r.url.endsWith("/api/v1/reports") && r.method === "POST",
      );
      expect(queued?.body).toMatchObject({
        reportType: "attendance_report",
        officeIds: ["o-1"],
        technicianIds: ["u-1"],
      });
      expect(
        sentRequests().some((r) => r.url.includes("/attendance/offices?includeArchived=true")),
      ).toBe(true);
    } finally {
      URL.createObjectURL = realCreate;
      URL.revokeObjectURL = realRevoke;
    }
  });

  it("keeps generating all-offices/all-employees when both scope lists fail", async () => {
    setRespond((url) => {
      if (url.includes("/attendance/offices") || url.includes("/attendance/enrolments")) {
        return jsonResponse({}, 500);
      }
      return respondDefault(url);
    });
    const realCreate = URL.createObjectURL;
    const realRevoke = URL.revokeObjectURL;
    URL.createObjectURL = () => "blob:report";
    URL.revokeObjectURL = () => {};
    try {
      renderAttendance("/admin/company/attendance?tab=report");
      const report = await card("Attendance report");
      expect(
        within(report).getByText(
          /We could not load the office list\. The report will include all offices\./,
        ),
      ).toBeInTheDocument();
      expect(
        within(report).getByText(
          /We could not load the employee list\. The report will include all employees\./,
        ),
      ).toBeInTheDocument();
      fireEvent.click(within(report).getByRole("button", { name: "Download Report" }));
      await screen.findByText(/Report downloaded successfully/, {}, { timeout: 6000 });
      const queued = sentRequests().find(
        (r) => r.url.endsWith("/api/v1/reports") && r.method === "POST",
      );
      expect(queued?.body).toMatchObject({
        reportType: "attendance_report",
        officeIds: [],
        technicianIds: [],
      });
    } finally {
      URL.createObjectURL = realCreate;
      URL.revokeObjectURL = realRevoke;
    }
  });

  it("degrades a dead history to its own retry line inside the card", async () => {
    historyFails = true;
    renderAttendance("/admin/company/attendance?tab=report");
    const report = await card("Attendance report");
    expect(within(report).getByText(/We could not load your report history/)).toBeInTheDocument();
    // The pickers still work — the history is not the whole tab.
    expect(within(report).getByRole("button", { name: "Download Report" })).toBeInTheDocument();
  });

  it("says the report downloaded only when the file reached the browser", async () => {
    const realCreate = URL.createObjectURL;
    const realRevoke = URL.revokeObjectURL;
    URL.createObjectURL = () => "blob:report";
    URL.revokeObjectURL = () => {};
    try {
      renderAttendance("/admin/company/attendance?tab=report");
      const report = await card("Attendance report");
      fireEvent.click(within(report).getByRole("button", { name: "Download Report" }));
      // The card polls before it fetches the file.
      expect(
        await screen.findByText(/Report downloaded successfully/, {}, { timeout: 6000 }),
      ).toBeInTheDocument();
      expect(screen.queryByText(/did not save the file/)).toBeNull();
      const queued = sentRequests().filter(
        (r) => r.url.endsWith("/api/v1/reports") && r.method === "POST",
      );
      expect(queued[0].body).toMatchObject({ reportType: "attendance_report" });
    } finally {
      URL.createObjectURL = realCreate;
      URL.revokeObjectURL = realRevoke;
    }
  });

  it("never claims a download when the origin refuses the file", async () => {
    reportFileFails = true;
    renderAttendance("/admin/company/attendance?tab=report");
    const report = await card("Attendance report");
    fireEvent.click(within(report).getByRole("button", { name: "Download Report" }));
    expect(
      await screen.findByText(/did not save the file/, {}, { timeout: 6000 }),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Report downloaded successfully/)).toBeNull();
  });

  it("holds the download and says why when a date was cleared", async () => {
    renderAttendance("/admin/company/attendance?tab=report");
    const report = await card("Attendance report");
    const from = within(report).getByLabelText("From Date") as HTMLInputElement;
    fireEvent.change(from, { target: { value: "" } });
    const button = within(report).getByRole("button", { name: "Download Report" });
    expect((button as HTMLButtonElement).disabled).toBe(true);
    expect(
      within(report).getByText("Please select both start and end dates to download the report."),
    ).toBeInTheDocument();
  });
});

describe("AdminAttendancePage: the tabs are addresses", () => {
  it("preserves month filters across a tab round trip", async () => {
    renderAttendance("/admin/company/attendance?chip=absent&office=Andheri&sort=az&pageSize=25");
    await card("Attendance this month");
    expect(screen.getByRole("link", { name: "Report" })).toHaveAttribute(
      "href",
      "/admin/company/attendance?chip=absent&office=Andheri&sort=az&pageSize=25&tab=report",
    );
    expect(screen.getByRole("link", { name: "This month" })).toHaveAttribute(
      "href",
      "/admin/company/attendance?chip=absent&office=Andheri&sort=az&pageSize=25",
    );
    renderAt("/admin/company/attendance?tab=report");
    await card("Attendance report");
    expect(screen.getByRole("link", { name: "This month" })).toHaveAttribute(
      "href",
      "/admin/company/attendance",
    );
  });

  it("highlights the destination tab while both directions are loading", async () => {
    function deferredResponse() {
      let resolve!: (value: Response) => void;
      const promise = new Promise<Response>((done) => {
        resolve = done;
      });
      return { promise, resolve };
    }
    const reportsGate = deferredResponse();
    let monthlyGate: ReturnType<typeof deferredResponse> | null = null;
    setRespond((url) => {
      if (url.includes("/reports?reportType=")) return reportsGate.promise;
      if (url.includes("/attendance/monthly")) {
        if (monthlyGate) return monthlyGate.promise;
        return respondDefault(url);
      }
      return respondDefault(url);
    });
    renderAttendance("/admin/company/attendance?chip=absent");
    await card("Attendance this month");
    fireEvent.click(screen.getByRole("link", { name: "Report" }));
    await waitFor(() => {
      expect(screen.getByRole("link", { name: "Report" })).toHaveAttribute("aria-current", "page");
    });
    await act(async () => {
      reportsGate.resolve(jsonResponse({ data: [], nextCursor: null, hasMore: false }));
    });
    await card("Attendance report");
    monthlyGate = deferredResponse();
    fireEvent.click(screen.getByRole("link", { name: "This month" }));
    await waitFor(() => {
      expect(screen.getByRole("link", { name: "This month" })).toHaveAttribute(
        "aria-current",
        "page",
      );
    });
    expect(screen.getByRole("link", { name: "Report" }).getAttribute("aria-current")).toBeNull();
    await act(async () => {
      monthlyGate!.resolve(
        jsonResponse({
          from: "2026-11-01",
          to: "2026-11-14",
          employees: [],
        }),
      );
    });
    await card("Attendance this month");
    expect(screen.getByRole("link", { name: "This month" })).toHaveAttribute(
      "href",
      "/admin/company/attendance?chip=absent",
    );
  });

  it("marks the active tab and rides the tab on the link", async () => {
    renderAttendance();
    await card("Attendance this month");
    const month = screen.getByRole("link", { name: "This month" });
    // The first tab is the bare address; the strip's other tabs carry ?tab=.
    expect(month).toHaveAttribute("href", "/admin/company/attendance");
    expect(month).toHaveAttribute("aria-current", "page");
    const report = screen.getByRole("link", { name: "Report" });
    expect(report).toHaveAttribute("href", "/admin/company/attendance?tab=report");
    expect(report.getAttribute("aria-current")).toBeNull();
  });

  it("marks the report tab active on its own address", async () => {
    renderAttendance("/admin/company/attendance?tab=report");
    await card("Attendance report");
    expect(screen.getByRole("link", { name: "Report" })).toHaveAttribute("aria-current", "page");
    expect(
      screen.getByRole("link", { name: "This month" }).getAttribute("aria-current"),
    ).toBeNull();
  });
});

describe("AdminAttendancePage: the owner's console shell", () => {
  it("greets the owner by the loader's name, wears the Owner pill and breadcrumbs the console with a single h1", async () => {
    renderAttendance();
    await card("Attendance this month");
    // The greeting is the loader's users/me name ("Ravi Kumar"), not the
    // session's short name ("Ravi"). The Owner pill is beside the heading,
    // never part of its accessible name.
    const heading = screen.getByRole("heading", { level: 1, name: "Hello, Ravi Kumar" });
    expect(heading.textContent).toBe("Hello, Ravi Kumar");
    const pill = screen.getByText("Owner");
    expect(heading.contains(pill)).toBe(false);
    expect(heading.parentElement?.contains(pill)).toBe(true);
    expect(screen.getByLabelText("Breadcrumb").textContent).toBe("Console›Attendance");
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    // The month card is the h2 under the greeting — no skipped level.
    expect(
      screen.getByRole("heading", { level: 2, name: "Attendance this month" }),
    ).toBeInTheDocument();
    const levels = screen.getAllByRole("heading").map((h) => Number(h.tagName.slice(1)));
    for (let i = 1; i < levels.length; i++) {
      expect(levels[i] - levels[i - 1]).toBeLessThanOrEqual(1);
    }
  });

  it("sums the whole roster into the four tally tiles", async () => {
    renderAttendance();
    await card("Attendance this month");
    const tileOf = (label: string): HTMLElement => {
      const tile = screen.getByText(label).closest("div[data-tone]");
      if (tile === null) throw new Error(`no tile labelled ${label}`);
      return tile as HTMLElement;
    };
    // 9+14+12 worked · 1+0+2 half · 2+0+0 late · 1 leave · 3+0+1 absent.
    expect(within(tileOf("Worked days")).getByText("35")).toBeTruthy();
    expect(within(tileOf("Half days & late")).getByText("5")).toBeTruthy();
    expect(
      within(tileOf("Half days & late")).getByText("3 half days · 2 late arrivals"),
    ).toBeTruthy();
    expect(within(tileOf("On approved leave")).getByText("1")).toBeTruthy();
    expect(within(tileOf("Absent graded")).getByText("4")).toBeTruthy();
  });

  it("offers the export beside the greeting on the month tab only", async () => {
    renderAttendance();
    await card("Attendance this month");
    expect((screen.getByRole("button", { name: "Export CSV" }) as HTMLButtonElement).disabled).toBe(
      false,
    );
    expect(screen.getByText("Exports all employees")).toBeInTheDocument();
    renderAt("/admin/company/attendance?tab=report");
    await card("Attendance report");
    expect(screen.queryByRole("button", { name: "Export CSV" })).toBeNull();
  });

  it("sends a team that is not enrolled to attendance set-up, not the invite form", async () => {
    setRespond((url) => {
      if (url.includes("/attendance/monthly"))
        return jsonResponse({ from: "2026-11-01", to: "2026-11-14", employees: [] });
      // The team exists — the roster is empty because nobody is enrolled yet,
      // not because the company has no employees.
      if (url.endsWith("/members"))
        return jsonResponse([
          {
            userId: "u-emp-1",
            membershipId: "m-1",
            name: "Priya Nair",
            role: "employee",
            status: "active",
            isOwner: false,
          },
        ]);
      return respondDefault(url);
    });
    renderAttendance();
    await card("Attendance this month");
    expect(
      screen.getByText(/Your team is here, but nobody is enrolled for attendance/),
    ).toBeTruthy();
    // Sending this owner to invite people they already have would be wrong;
    // the recovery is attendance set-up.
    expect(screen.queryByRole("link", { name: "Invite your first employee" })).toBeNull();
    const exportButton = screen.getByRole("button", { name: "Export CSV" }) as HTMLButtonElement;
    expect(exportButton.disabled).toBe(true);
    expect(exportButton).toHaveAttribute("title", "No attendance to export yet");
  });

  it("offers the invite only when the company has no team at all", async () => {
    setRespond((url) => {
      if (url.includes("/attendance/monthly"))
        return jsonResponse({ from: "2026-11-01", to: "2026-11-14", employees: [] });
      // The owner alone is not a team — they are not on attendance.
      if (url.endsWith("/members"))
        return jsonResponse([
          {
            userId: "u-own",
            membershipId: "m-0",
            name: "Ravi Kumar",
            role: "company_admin",
            status: "active",
            isOwner: true,
          },
        ]);
      return respondDefault(url);
    });
    renderAttendance();
    await card("Attendance this month");
    expect(screen.getByText(/No employees added yet. Invite your first employee/)).toBeTruthy();
    const nextStep = screen.getByRole("link", { name: "Invite your first employee" });
    expect(nextStep).toHaveAttribute("href", "/admin/company/employees");
  });
});

describe("AdminAttendancePage: the chips and their whole-roster counts", () => {
  it("counts the roster on each chip", async () => {
    renderAttendance();
    await card("Attendance this month");
    const group = screen.getByRole("group", { name: "Filter employees by attendance" });
    expect(group.textContent).toContain("All3");
    expect(group.textContent).toContain("Present3");
    expect(group.textContent).toContain("Late1");
    expect(group.textContent).toContain("Absent2");
    // Nothing is set yet, so there is nothing to clear.
    expect(screen.queryByRole("button", { name: "Clear all" })).toBeNull();
  });

  it("keeps the counts whole-roster while a chip is active, and marks the chip", async () => {
    renderAttendance("/admin/company/attendance?chip=absent");
    await card("Attendance this month");
    const group = screen.getByRole("group", { name: "Filter employees by attendance" });
    expect(group.textContent).toContain("All3");
    expect(group.textContent).toContain("Present3");
    expect(group.textContent).toContain("Absent2");
    const absent = Array.from(group.querySelectorAll("a")).find((a) =>
      (a.textContent ?? "").startsWith("Absent"),
    );
    expect(absent).toHaveAttribute("aria-current", "true");
  });

  it("a chip click filters the rows in the browser without refetching the month", async () => {
    renderAttendance();
    await card("Attendance this month");
    const group = screen.getByRole("group", { name: "Filter employees by attendance" });
    const absent = Array.from(group.querySelectorAll("a")).find((a) =>
      (a.textContent ?? "").startsWith("Absent"),
    );
    fireEvent.click(absent!);
    // Priya (3 absent days) and Divya (1) stay; Amit (0) drops out.
    expect(screen.getByText("Priya Nair")).toBeTruthy();
    expect(screen.getByText("Divya Bhat")).toBeTruthy();
    expect(screen.queryByText("Amit Sharma")).toBeNull();
    // The expensive monthly endpoint ran once — for the page, not per filter.
    expect(sentRequests().filter((r) => r.url.includes("/attendance/monthly")).length).toBe(1);
  });

  it("Clear all resets every filter and disappears once nothing is set", async () => {
    renderAttendance("/admin/company/attendance?chip=late&office=Andheri&sort=az");
    await card("Attendance this month");
    // The late chip: only Priya (2 late arrivals) shows.
    expect(screen.queryByText("Amit Sharma")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Clear all" }));
    await waitFor(() => {
      expect(screen.getByText("Amit Sharma")).toBeTruthy();
    });
    expect(screen.queryByRole("button", { name: "Clear all" })).toBeNull();
  });
});

describe("AdminAttendancePage: the office filter and the sort", () => {
  it("narrows to one office and names it on the dropdown", async () => {
    renderAttendance("/admin/company/attendance?office=Andheri");
    const month = await card("Attendance this month");
    expect(within(month).getByText("Amit Sharma")).toBeTruthy();
    expect(within(month).queryByText("Divya Bhat")).toBeNull();
    expect(screen.getByRole("button", { name: "Office: Andheri" })).toBeTruthy();
  });

  it("No office keeps only the employees outside every office", async () => {
    renderAttendance("/admin/company/attendance?office=__none__");
    const month = await card("Attendance this month");
    expect(within(month).getByText("Divya Bhat")).toBeTruthy();
    // Their office cell reads an em dash, not a made-up office.
    expect(within(month).getAllByText("—").length).toBeGreaterThanOrEqual(1);
    expect(within(month).queryByText("Priya Nair")).toBeNull();
    expect(screen.getByRole("button", { name: "Office: No office" })).toBeTruthy();
  });

  it("an office literally named none filters by name; the sentinel still means no office", async () => {
    const oneOff = (name: string, officeName: string | null): Record<string, unknown> => ({
      employeeId: `u-${name}`,
      employeeName: name,
      officeName,
      summary: {
        daysWorked: 10,
        halfDays: 0,
        lateCount: 0,
        leave: 0,
        weeklyOffs: 2,
        holidays: 1,
        workedOnHoliday: 0,
        absent: 0,
        checkoutMissing: 0,
      },
    });
    setRespond((url) => {
      if (url.includes("/attendance/monthly")) {
        return jsonResponse({
          from: "2026-11-01",
          to: "2026-11-14",
          employees: [oneOff("Narmada Roy", "none"), oneOff("Meera Rao", null)],
        });
      }
      return respondDefault(url);
    });
    // A hand-typed ?office=none is an office NAME, never the sentinel.
    renderAttendance("/admin/company/attendance?office=none");
    let month = await card("Attendance this month");
    expect(within(month).getByText("Narmada Roy")).toBeTruthy();
    expect(within(month).queryByText("Meera Rao")).toBeNull();
    renderAt("/admin/company/attendance?office=__none__");
    month = await card("Attendance this month");
    expect(within(month).getByText("Meera Rao")).toBeTruthy();
    expect(within(month).queryByText("Narmada Roy")).toBeNull();
  });

  it("a hand-typed office that outlives its name still says Chosen office and filters to nothing", async () => {
    renderAttendance("/admin/company/attendance?office=Nowhere%20Branch");
    await card("Attendance this month");
    expect(screen.getByRole("button", { name: "Office: Chosen office" })).toBeTruthy();
    expect(screen.getByText(/No employees match these filters/)).toBeTruthy();
    // The pager survives so the owner can page back out of the dead filter.
    expect(screen.getByLabelText("Pages")).toBeTruthy();
  });

  it("orders most-absent first by default, and the name sort rides the address", async () => {
    renderAttendance();
    const month = await card("Attendance this month");
    // Priya (3 absent) before Divya (1) before Amit (0) — late breaks a tie.
    expect(
      within(month)
        .getAllByText(/^(Priya Nair|Amit Sharma|Divya Bhat)$/)
        .map((n) => n.textContent),
    ).toEqual(["Priya Nair", "Divya Bhat", "Amit Sharma"]);
    expect(screen.getByRole("button", { name: "Sort: Most absent" })).toBeTruthy();

    renderAt("/admin/company/attendance?sort=az");
    const monthAz = await card("Attendance this month");
    expect(
      within(monthAz)
        .getAllByText(/^(Priya Nair|Amit Sharma|Divya Bhat)$/)
        .map((n) => n.textContent),
    ).toEqual(["Amit Sharma", "Divya Bhat", "Priya Nair"]);
    expect(screen.getByRole("button", { name: "Sort: Name A–Z" })).toBeTruthy();
  });
});

describe("AdminAttendancePage: the pager over a wide roster", () => {
  /** Twelve same-shaped employees — enough to fill two pages of ten. */
  function wideRoster(): void {
    setRespond((url) => {
      if (url.includes("/attendance/monthly")) {
        return jsonResponse({
          from: "2026-11-01",
          to: "2026-11-14",
          employees: Array.from({ length: 12 }, (_, i) => ({
            employeeId: `u-${i + 1}`,
            employeeName: `Employee ${String(i + 1).padStart(2, "0")}`,
            officeName: "Andheri",
            summary: {
              daysWorked: 10,
              halfDays: 0,
              lateCount: 0,
              leave: 0,
              weeklyOffs: 2,
              holidays: 1,
              workedOnHoliday: 0,
              absent: 0,
              checkoutMissing: 0,
            },
          })),
        });
      }
      return respondDefault(url);
    });
  }

  it("says what is showing and pages a roster wider than one page", async () => {
    wideRoster();
    renderAttendance();
    await card("Attendance this month");
    expect(screen.getByText(/Showing 1–10 of 12 employees/)).toBeTruthy();
    expect(screen.getByText("Employee 01")).toBeTruthy();
    expect(screen.queryByText("Employee 12")).toBeNull();
    fireEvent.click(screen.getByLabelText("Next page"));
    await waitFor(() => {
      expect(screen.getByText(/Showing 11–12 of 12 employees/)).toBeTruthy();
    });
    expect(screen.getByText("Employee 12")).toBeTruthy();
    expect(screen.queryByText("Employee 01")).toBeNull();
    // Page 2 of 2: the walk ran out, so no further step is offered.
    expect(screen.queryByLabelText("Next page")).toBeNull();
    expect(screen.getByLabelText("Previous page")).toBeTruthy();
  });

  it("the go-to form rejects a page outside the range, then jumps", async () => {
    wideRoster();
    renderAttendance("/admin/company/attendance?page=2");
    await card("Attendance this month");
    const input = screen.getByLabelText("Go to page");
    fireEvent.change(input, { target: { value: "9" } });
    fireEvent.submit(input.closest("form")!);
    expect(screen.getByText("Enter a page from 1 to 2.")).toBeTruthy();
    fireEvent.change(input, { target: { value: "1" } });
    fireEvent.submit(input.closest("form")!);
    await waitFor(() => {
      expect(screen.getByText(/Showing 1–10 of 12 employees/)).toBeTruthy();
    });
  });

  it("a filtered view with zero matches keeps the pager", async () => {
    wideRoster();
    renderAttendance("/admin/company/attendance?office=Nowhere&page=5");
    await card("Attendance this month");
    expect(screen.getByText(/No employees match these filters/)).toBeTruthy();
    expect(screen.getByLabelText("Pages")).toBeTruthy();
  });
});

describe("AdminAttendancePage: only owners get in", () => {
  it("bounces a member back to their own console (Me)", async () => {
    setRespond((url) => {
      if (url.endsWith("/users/me")) {
        return jsonResponse({
          id: "u-emp",
          role: "employee",
          name: "Priya Nair",
          platformAdmin: false,
          canCreateJobs: true,
          jobApprovalRequired: true,
        });
      }
      return respondDefault(url);
    });
    writeSession({ token: "tok-1", name: "Priya" });
    const router = createMemoryRouter(routes, { initialEntries: ["/admin/company/attendance"] });
    render(<RouterProvider router={router} />);
    // The gate bounces to /admin, whose index forwards a member to Me — the
    // final address, not the intermediate hop.
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/admin/me");
    });
  });
});

describe("AdminAttendancePage: revalidation follows the address", () => {
  it("a tab change refetches only the new tab's endpoint and swaps the panel", async () => {
    renderAttendance();
    await card("Attendance this month");
    expect(sentRequests().some((r) => r.url.includes("/reports?reportType="))).toBe(false);
    fireEvent.click(screen.getByRole("link", { name: "Report" }));
    await waitFor(() => {
      expect(
        sentRequests().some((r) => r.url.includes("/reports?reportType=attendance_report")),
      ).toBe(true);
    });
    await card("Attendance report");
    // The month table is gone — and the expensive monthly endpoint did not
    // rerun for the tab change (the clause's true path).
    expect(screen.queryByText("Priya Nair")).toBeNull();
    expect(sentRequests().filter((r) => r.url.includes("/attendance/monthly")).length).toBe(1);
  });

  it("Try again on a failed month re-issues the monthly request and recovers", async () => {
    monthlyFails = true;
    renderAttendance();
    expect(await screen.findByText(/This page could not load/)).toBeInTheDocument();
    monthlyFails = false;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => {
      expect(sentRequests().filter((r) => r.url.includes("/attendance/monthly")).length).toBe(2);
    });
    await card("Attendance this month");
    expect(screen.getByText("Priya Nair")).toBeTruthy();
  });
});

describe("AdminAttendancePage: the export carries the whole book", () => {
  it("Export CSV keeps every employee even while a chip trims the table", async () => {
    const saved: Blob[] = [];
    const originalCreate = URL.createObjectURL;
    const originalRevoke = URL.revokeObjectURL;
    const originalClick = HTMLAnchorElement.prototype.click;
    URL.createObjectURL = ((blob: Blob) => {
      saved.push(blob);
      return "blob:stub";
    }) as typeof URL.createObjectURL;
    URL.revokeObjectURL = (() => {}) as typeof URL.revokeObjectURL;
    HTMLAnchorElement.prototype.click = function click() {};
    try {
      renderAttendance("/admin/company/attendance?chip=absent");
      await card("Attendance this month");
      // Amit (0 absent days) is trimmed off the screen…
      expect(screen.queryByText("Amit Sharma")).toBeNull();
      fireEvent.click(screen.getByRole("button", { name: "Export CSV" }));
      await waitFor(() => expect(saved.length).toBe(1));
      const text = await saved[0].text();
      // …but the file keeps everyone: the filter lives in the address, the
      // book in the payload.
      expect(text).toContain('"Priya Nair"');
      expect(text).toContain('"Amit Sharma"');
      expect(text).toContain('"Divya Bhat"');
    } finally {
      URL.createObjectURL = originalCreate;
      URL.revokeObjectURL = originalRevoke;
      HTMLAnchorElement.prototype.click = originalClick;
    }
  });
});

/** A second render in one test must clean up the first — the helper keeps the
 *  navigation entry honest for follow-up renders. */
function renderAt(path: string): void {
  cleanup();
  renderAttendance(path);
}
