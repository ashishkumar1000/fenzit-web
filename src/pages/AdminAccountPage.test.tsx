import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { cleanup, render, screen, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { routes } from "../app/routes";
import { writeSession } from "../services/session";
import { resetToastsForTests } from "../components/ui/toastStore";
import {
  clearApiBase,
  installFetchMock,
  jsonResponse,
  restoreFetchMock,
  setRespond,
  useApiBase,
} from "../testing/fetchMock";

// The staff Account page's lookup-failure state. It shares one notice with
// Inspect: the same heading, the same recovery line, no retry of its own —
// the search form above is the way back. The drawing beside it is decoration.

beforeAll(() => {
  useApiBase();
});

afterAll(() => {
  clearApiBase();
});

beforeEach(() => {
  installFetchMock();
  setRespond(respondDefault);
  resetToastsForTests();
});

function respondDefault(url: string): Response {
  if (url.endsWith("/users/me")) {
    return jsonResponse({
      id: "u-staff",
      role: null,
      name: "Gita Menon",
      platformAdmin: true,
      email: "gita@example.com",
      countryCode: "+91",
      phoneNumber: "9100000001",
      employeeCode: null,
      status: "active",
    });
  }
  if (url.includes("/admin/users/lookup")) return jsonResponse(dashboardFailure(), 500);
  // The dial-code select: an empty list degrades to the India fallback.
  if (url.includes("/country-codes")) return jsonResponse([]);
  throw new TypeError(`offline in tests: ${url}`);
}

function dashboardFailure(): Record<string, unknown> {
  return { error_code: "internal_error", message: "Something went wrong" };
}

afterEach(() => {
  restoreFetchMock();
  window.localStorage.clear();
  window.sessionStorage.clear();
  cleanup();
  resetToastsForTests();
});

function renderAccount(): void {
  const router = createMemoryRouter(routes, {
    initialEntries: ["/admin/account?number=9876543210"],
  });
  render(<RouterProvider router={router} />);
}

describe("AdminAccountPage: the lookup-failed notice", () => {
  it("says the lookup failed, names the recovery, and offers no retry of its own", async () => {
    writeSession({ token: "tok-1", name: "Gita" });
    renderAccount();
    const alert = await screen.findByRole("alert");
    expect(within(alert).getByText("The lookup failed")).toBeTruthy();
    expect(within(alert).getByText("The lookup did not go through. Search again.")).toBeTruthy();
    expect(within(alert).queryByRole("button")).toBeNull();
  });

  it("hides the drawing from assistive technology — the sentence is the information", async () => {
    writeSession({ token: "tok-1", name: "Gita" });
    renderAccount();
    const alert = await screen.findByRole("alert");
    const art = alert.querySelector("svg");
    expect(art).not.toBeNull();
    expect(art?.getAttribute("aria-hidden")).toBe("true");
    expect(art?.getAttribute("focusable")).toBe("false");
    // No stray image role: nothing announces the picture.
    expect(screen.queryByRole("img")).toBeNull();
  });
});

function dossier(): Record<string, unknown> {
  return {
    user: {
      id: "u-1",
      name: null,
      countryCode: "+91",
      phoneNumber: "9876543210",
      email: null,
      platformAdmin: false,
      disabled: false,
      createdAt: "2026-01-05T04:30:00Z",
      lastSignInAt: null,
      authCreatedAt: null,
    },
    counts: {
      jobs: 0,
      skills: 0,
      auditRows: 0,
      membershipsAll: 0,
      notifications: 0,
      attendanceRecords: 0,
      attendanceAttempts: 0,
      leaveRequests: 0,
      reports: 0,
      activityRows: 0,
      invitesSent: 0,
    },
    memberships: [],
    offices: [],
    jobs: [],
    attendance: {
      recent: [],
      attempts: [],
      records: 0,
      attemptsCount: 0,
      corrections: 0,
      overrides: 0,
      overridesAuthored: 0,
      weeklyOff: 0,
      enrolments: 0,
    },
    leave: [],
    leaveDays: [],
    leaveEvents: [],
    skills: [],
    invites: { sent: [], invitedBy: null },
    authored: { corrections: [] },
    notifications: [],
    audit: [],
    activity: [],
    reports: [],
    company: null,
  };
}

function serveLookup(status: number, body: unknown): void {
  setRespond((url) => {
    if (url.endsWith("/users/me")) {
      return jsonResponse({
        id: "u-staff",
        role: null,
        name: "Gita Menon",
        platformAdmin: true,
        email: "gita@example.com",
        countryCode: "+91",
        phoneNumber: "9100000001",
        employeeCode: null,
        status: "active",
      });
    }
    if (url.includes("/admin/users/lookup")) return jsonResponse(body, status);
    if (url.includes("/country-codes")) {
      return jsonResponse([{ dialCode: "+91", countryName: "India", iso2: "IN" }]);
    }
    throw new TypeError(`offline in tests: ${url}`);
  });
}

describe("AdminAccountPage: lookup outcomes", () => {
  it("names the searched number when nobody has it", async () => {
    writeSession({ token: "tok-1", name: "Gita" });
    serveLookup(404, { error_code: "RESOURCE_NOT_FOUND", message: "no user" });
    renderAccount();
    const title = await screen.findByText("No one has this number");
    const notice = title.closest('[role="status"]') as HTMLElement;
    expect(within(notice).getByText("No one has the number +919876543210.")).toBeTruthy();
  });

  it("says the number does not look right on a 400", async () => {
    writeSession({ token: "tok-1", name: "Gita" });
    serveLookup(400, { error_code: "VALIDATION_ERROR", message: "bad phone" });
    renderAccount();
    const title = await screen.findByText("That number does not look right");
    const notice = title.closest('[role="status"]') as HTMLElement;
    expect(
      within(notice).getByText("Check the country code and the number, then try again."),
    ).toBeTruthy();
  });

  it("renders the found dossier without a company picker or subscription card", async () => {
    writeSession({ token: "tok-1", name: "Gita" });
    serveLookup(200, dossier());
    renderAccount();
    expect(await screen.findByRole("heading", { level: 2, name: "No Name" })).toBeInTheDocument();
    expect(screen.getByText("Never Signed In")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Subscription" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "Select Company to Manage" })).toBeNull();
    expect(screen.queryByText(/You are currently managing/)).toBeNull();
    expect(screen.queryByText(/Please select a company below/)).toBeNull();
    expect(screen.getByRole("heading", { level: 1, name: "Account details" })).toBeInTheDocument();
  });
});
