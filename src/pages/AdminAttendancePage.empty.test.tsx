import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { cleanup, render, screen, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { routes } from "../app/routes";
import { writeSession } from "../services/session";
import {
  clearApiBase,
  installFetchMock,
  jsonResponse,
  restoreFetchMock,
  setRespond,
  useApiBase,
} from "../testing/fetchMock";

// Attendance month boundaries beyond the main suite: when the roster is
// empty and the headcount read fails, the empty copy stays honest (no
// invite/set-up claim); the default sort breaks equal absences by lates.

beforeAll(() => useApiBase());
afterAll(() => clearApiBase());

let monthlyEmployees: Record<string, unknown>[];
let membersFail: boolean;

beforeEach(() => {
  monthlyEmployees = [];
  membersFail = true;
  installFetchMock();
  setRespond(respondDefault);
});

afterEach(() => {
  restoreFetchMock();
  window.localStorage.clear();
  cleanup();
});

function employee(
  name: string,
  absent: number,
  lateCount: number,
  officeName: string | null = "Andheri",
): Record<string, unknown> {
  return {
    employeeId: `u-${name}`,
    employeeName: name,
    officeName,
    summary: {
      daysWorked: 10,
      halfDays: 0,
      lateCount,
      leave: 0,
      weeklyOffs: 2,
      holidays: 1,
      workedOnHoliday: 0,
      absent,
      checkoutMissing: 0,
    },
  };
}

function respondDefault(url: string): Response {
  if (url.endsWith("/users/me")) {
    return jsonResponse({
      id: "u-owner",
      role: "company_admin",
      name: "Ravi Kumar",
      platformAdmin: false,
      isOwner: true,
    });
  }
  if (url.includes("/attendance/monthly")) {
    return jsonResponse({
      from: "2026-11-01",
      to: "2026-11-14",
      employees: monthlyEmployees,
    });
  }
  if (url.endsWith("/members")) {
    return membersFail ? jsonResponse({}, 500) : jsonResponse([]);
  }
  if (url.endsWith("/attendance/leave/summary")) {
    return jsonResponse({ activeEmployees: 0, counts: { pending: 0 } });
  }
  if (url.includes("/reports?reportType=")) {
    return jsonResponse({ data: [], nextCursor: null, hasMore: false });
  }
  return jsonResponse([]);
}

function renderAttendance(): void {
  writeSession({ token: "tok-1", name: "Ravi" });
  const router = createMemoryRouter(routes, {
    initialEntries: ["/admin/company/attendance"],
  });
  render(<RouterProvider router={router} />);
}

describe("AdminAttendancePage: empty roster boundaries", () => {
  it("stays honest when both the roster and the headcount read are unavailable", async () => {
    renderAttendance();
    const heading = await screen.findByRole("heading", { name: "Attendance this month" });
    const month = heading.closest("section") as HTMLElement;
    expect(
      within(month).getByText(
        "No attendance tracked yet. Attendance appears here once employees are enrolled and check in.",
      ),
    ).toBeInTheDocument();
    expect(within(month).queryByRole("link", { name: "Invite your first employee" })).toBeNull();
    expect(within(month).queryByText(/Your team is here, but nobody is enrolled/)).toBeNull();
  });

  it("counts only active non-owner members as the team when attendance is empty", async () => {
    monthlyEmployees = [];
    setRespond((url) => {
      if (url.endsWith("/members")) {
        return jsonResponse([
          {
            userId: "u-active",
            membershipId: "m-1",
            name: "Active Employee",
            role: "employee",
            status: "active",
            isOwner: false,
          },
          {
            userId: "u-off",
            membershipId: "m-2",
            name: "Inactive Employee",
            role: "employee",
            status: "deactivated",
            isOwner: false,
          },
          {
            userId: "u-invited",
            membershipId: "m-3",
            name: "Invited Person",
            role: "employee",
            status: "invited",
            isOwner: false,
          },
          {
            userId: "u-owner",
            membershipId: "m-4",
            name: "Owner",
            role: "company_admin",
            status: "active",
            isOwner: true,
          },
        ]);
      }
      return respondDefault(url);
    });
    renderAttendance();
    const heading = await screen.findByRole("heading", { name: "Attendance this month" });
    const month = heading.closest("section") as HTMLElement;
    expect(
      within(month).getByText(/Your team is here, but nobody is enrolled for attendance/),
    ).toBeInTheDocument();
  });

  it("treats invited people as a pending team, not a brand-new company", async () => {
    monthlyEmployees = [];
    setRespond((url) => {
      if (url.endsWith("/members")) {
        return jsonResponse([
          {
            userId: "u-invited",
            membershipId: "m-1",
            name: "Invited Person",
            role: "employee",
            status: "invited",
            isOwner: false,
          },
          {
            userId: "u-off",
            membershipId: "m-2",
            name: "Inactive Employee",
            role: "employee",
            status: "deactivated",
            isOwner: false,
          },
          {
            userId: "u-owner",
            membershipId: "m-3",
            name: "Owner",
            role: "company_admin",
            status: "active",
            isOwner: true,
          },
        ]);
      }
      return respondDefault(url);
    });
    renderAttendance();
    const heading = await screen.findByRole("heading", { name: "Attendance this month" });
    const month = heading.closest("section") as HTMLElement;
    expect(
      within(month).getByText(/Your team is here, but nobody is enrolled for attendance/),
    ).toBeInTheDocument();
  });

  it("treats deactivated people and the owner alone as no team yet", async () => {
    monthlyEmployees = [];
    setRespond((url) => {
      if (url.endsWith("/members")) {
        return jsonResponse([
          {
            userId: "u-off",
            membershipId: "m-1",
            name: "Inactive Employee",
            role: "employee",
            status: "deactivated",
            isOwner: false,
          },
          {
            userId: "u-owner",
            membershipId: "m-2",
            name: "Owner",
            role: "company_admin",
            status: "active",
            isOwner: true,
          },
        ]);
      }
      return respondDefault(url);
    });
    renderAttendance();
    const heading = await screen.findByRole("heading", { name: "Attendance this month" });
    const month = heading.closest("section") as HTMLElement;
    expect(
      within(month).getByText(/No employees added yet\. Invite your first employee/),
    ).toBeInTheDocument();
  });

  it("breaks equal absences by late count, then by name", async () => {
    membersFail = false;
    monthlyEmployees = [
      employee("Asha", 2, 1),
      employee("Cara", 2, 3),
      employee("Bina", 2, 3),
      employee("Dinesh", 0, 9),
    ];
    renderAttendance();
    const heading = await screen.findByRole("heading", { name: "Attendance this month" });
    const month = heading.closest("section") as HTMLElement;
    expect(
      within(month)
        .getAllByText(/^(Asha|Bina|Cara|Dinesh)$/)
        .map((node) => node.textContent),
    ).toEqual(["Bina", "Cara", "Asha", "Dinesh"]);
  });
});
