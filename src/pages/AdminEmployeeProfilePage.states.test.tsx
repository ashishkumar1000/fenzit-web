import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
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
} from "../testing/fetchMock";

// The profile page's edges beyond its happy tabs: the App access panel, a
// refused deactivate action shown on the page, the tab strip following a
// pending navigation, and a dirty employment dialog refusing Escape/backdrop.

const OWNER = {
  id: "u-owner",
  role: "company_admin",
  name: "Ravi Kumar",
  platformAdmin: false,
  email: null,
  countryCode: "+91",
  phoneNumber: "9900000001",
  employeeCode: null,
  status: "active",
};

function memberProfile(): Record<string, unknown> {
  return {
    userId: "u-a",
    membershipId: "m-a",
    name: "Asha V",
    email: "asha@example.com",
    countryCode: "+91",
    phoneNumber: "9800000002",
    employeeCode: "EMP-002",
    role: "employee",
    isOwner: false,
    status: "active",
    createdAt: "2026-01-01T00:00:00Z",
    avatarUrl: null,
    canCreateJobs: true,
    jobApprovalRequired: false,
    managerId: null,
    managerName: null,
    chain: [],
    headcount: 0,
    directReports: 0,
    skills: [],
  };
}

function employmentRow(): Record<string, unknown> {
  return {
    userId: "u-a",
    employeeCode: "EMP-002",
    joinDate: "2026-01-15",
    exitDate: null,
    pan: null,
    dateOfBirth: null,
    fatherName: null,
    motherName: null,
    spouseName: null,
    pfAccountNumber: null,
    uanNumber: null,
    designation: "Senior plumber",
    department: null,
    bankAccountNumber: null,
    ifscCode: null,
    bankName: null,
  };
}

function jobsPage() {
  return {
    data: [
      {
        id: "j-9",
        jobNumber: "JB-2026-0009",
        status: "in_progress",
        priority: "normal",
        scheduledStart: "2026-11-14T09:30:00Z",
        currentStep: null,
        skill: { id: "s-1", name: "Pipe Leak Repair" },
        technician: { id: "u-a", name: "Asha V" },
        customer: { id: "c-1", name: "Ravi Traders" },
        description: null,
        serviceLocation: "New Delhi",
        completedAt: null,
        createdAt: "2026-11-01T00:00:00Z",
        decidedAt: null,
        rejectionReason: null,
        currentStepIndex: null,
        workflowTemplate: null,
      },
    ],
    total: 1,
    page: 1,
    pageSize: 50,
    pages: 1,
    stats: {
      total: 1,
      scheduled: 0,
      inProgress: 1,
      pendingApproval: 0,
      completed: 0,
      cancelled: 0,
      rejected: 0,
      completed30d: 0,
    },
  };
}

type Config = {
  jobs?: () => Response | Promise<Response>;
  appAccess?: () => Response;
  patchActive?: () => Response;
  member?: Record<string, unknown>;
};

let config: Config = {};

function memberForRoute(): Record<string, unknown> {
  return { ...memberProfile(), ...config.member };
}

function companyAdminAccess(): Record<string, unknown> {
  return {
    membershipId: "m-a",
    userId: "u-a",
    name: "Asha V",
    employeeCode: "EMP-002",
    role: "company_admin",
    status: "active",
    modules: [
      {
        key: "payslips",
        label: "Payslips",
        companyEnabled: true,
        overrideEnabled: null,
        effective: true,
        updatedAt: null,
        updatedBy: null,
        updatedByName: null,
      },
    ],
  };
}

function route(url: string): Response | Promise<Response> {
  const parsed = new URL(url, "http://localhost");
  const path = parsed.pathname;
  if (path.endsWith("/users/me")) return jsonResponse(OWNER);
  if (path.endsWith("/attendance/leave/summary")) {
    return jsonResponse({
      activeEmployees: 1,
      counts: { pending: 0, approved: 0, revoked: 0, cancelled: 0, rejected: 0 },
    });
  }
  if (path.endsWith("/members")) return jsonResponse([memberForRoute()]);
  if (path.endsWith("/members/u-a/employment")) return jsonResponse(employmentRow());
  if (path.endsWith("/members/u-a/active")) return config.patchActive?.() ?? jsonResponse({});
  if (path.endsWith("/jobs/page")) return config.jobs?.() ?? jsonResponse(jobsPage());
  if (path.endsWith("/app-modules/members/u-a")) {
    return config.appAccess
      ? config.appAccess()
      : jsonResponse({
          membershipId: "m-a",
          userId: "u-a",
          name: "Asha V",
          employeeCode: "EMP-002",
          role: "employee",
          status: "active",
          modules: [
            {
              key: "payslips",
              label: "Payslips",
              companyEnabled: true,
              overrideEnabled: null,
              effective: true,
              updatedAt: null,
              updatedBy: null,
              updatedByName: null,
            },
          ],
        });
  }
  if (path.endsWith("/members/u-a")) return jsonResponse(memberForRoute());
  return jsonResponse({ error_code: "RESOURCE_NOT_FOUND", message: "not mocked" }, 404);
}

function renderAt(path: string): ReturnType<typeof createMemoryRouter> {
  writeSession({ token: "tok-1", name: "Ravi" });
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(<RouterProvider router={router} />);
  return router;
}

beforeAll(() => useApiBase());
afterAll(() => clearApiBase());
beforeEach(() => {
  config = {};
  installFetchMock();
  setRespond(route);
});
afterEach(() => {
  restoreFetchMock();
  window.localStorage.clear();
  cleanup();
});

describe("Employee profile: the App access tab", () => {
  it("renders the person's app settings and reads only that endpoint", async () => {
    renderAt("/admin/company/employees/u-a?tab=app-access");
    expect(
      await screen.findByRole("heading", { level: 3, name: "App access" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Payslips")).toBeInTheDocument();
    expect(screen.getByText("Company setting: on")).toBeInTheDocument();
    const reads = sentRequests().filter((r) => r.url.includes("/app-modules/members/u-a"));
    expect(reads).toHaveLength(1);
    expect(sentRequests().some((r) => r.url.endsWith("/employment"))).toBe(false);
  });

  it("settles a failed app-settings read as a retryable panel, not a blank page", async () => {
    config.appAccess = () => jsonResponse({ error_code: "INTERNAL_ERROR", message: "boom" }, 500);
    renderAt("/admin/company/employees/u-a?tab=app-access");
    expect(
      await screen.findByText("We could not load this employee's app settings."),
    ).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Asha V");
  });

  it("wires the member's owner flag so the real owner's app access is read-only on the page", async () => {
    config.member = { role: "company_admin", isOwner: true };
    config.appAccess = () => jsonResponse(companyAdminAccess());
    renderAt("/admin/company/employees/u-a?tab=app-access");
    expect(
      await screen.findByText(
        "Asha V is the company owner. Their app access cannot be changed here.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole("listitem")).toBeNull();
    expect(screen.queryByRole("button", { name: "On" })).toBeNull();
  });

  it("keeps the module controls on the page for a non-owner company admin", async () => {
    config.member = { role: "company_admin", isOwner: false };
    config.appAccess = () => jsonResponse(companyAdminAccess());
    renderAt("/admin/company/employees/u-a?tab=app-access");
    expect(await screen.findByText("Payslips")).toBeInTheDocument();
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
    expect(screen.queryByText(/cannot be changed here/)).toBeNull();
  });
});

describe("Employee profile: a refused deactivate action", () => {
  it("shows the refusal on the page and still sends the activate intent body", async () => {
    config.patchActive = () =>
      jsonResponse(
        { error_code: "FORBIDDEN", message: "Only the owner can change this person." },
        403,
      );
    renderAt("/admin/company/employees/u-a");
    await screen.findByText("Date of Birth");
    fireEvent.click(screen.getByRole("button", { name: "Deactivate" }));
    fireEvent.click(await screen.findByRole("button", { name: "Confirm Deactivation" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Only the owner can change this person.",
    );
    const patch = sentRequests().find(
      (r) => r.method === "PATCH" && r.url.endsWith("/members/u-a/active"),
    );
    expect(patch?.body).toEqual({ active: false });
  });
});

describe("Employee profile: a pending tab change", () => {
  it("moves the tab strip to the requested tab while its data is still loading", async () => {
    let release: (response: Response) => void = () => undefined;
    config.jobs = () =>
      new Promise<Response>((resolve) => {
        release = resolve;
      });
    const router = renderAt("/admin/company/employees/u-a");
    await screen.findByText("Date of Birth");

    let navigation: Promise<unknown> = Promise.resolve();
    act(() => {
      navigation = router.navigate("/admin/company/employees/u-a?tab=jobs");
    });
    const sections = screen.getByRole("navigation", { name: "Page sections" });
    await waitFor(() =>
      expect(within(sections).getByRole("link", { name: "Jobs" })).toHaveAttribute(
        "aria-current",
        "page",
      ),
    );
    expect(screen.getByText("Date of Birth")).toBeInTheDocument();

    await act(async () => {
      release(jsonResponse(jobsPage()));
      await navigation;
    });
    expect(await screen.findByText("JB-2026-0009")).toBeInTheDocument();
    expect(within(sections).getByRole("link", { name: "Jobs" })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });
});

describe("Employee profile: the employment dialog dismissals", () => {
  it("locks Escape and backdrop while dirty, then allows dismissal again after close and reopen", async () => {
    renderAt("/admin/company/employees/u-a");
    await screen.findByText("Date of Birth");
    fireEvent.click(screen.getByRole("button", { name: "Edit Profile" }));
    await screen.findByRole("heading", { name: "Employment details" });
    const dialog = screen.getByRole("dialog", { name: "Employment details for Asha V" });
    fireEvent.click(await within(dialog).findByRole("tab", { name: /^Personal/ }));
    const dob = await within(dialog).findByLabelText("Date of birth");
    fireEvent.change(dob, { target: { value: "2000-01-01" } });

    const cancel = new Event("cancel", { cancelable: true });
    fireEvent(dialog, cancel);
    expect(cancel.defaultPrevented).toBe(true);
    expect((dialog as HTMLDialogElement).open).toBe(true);

    fireEvent.click(dialog);
    expect((dialog as HTMLDialogElement).open).toBe(true);

    fireEvent.click(within(dialog).getByRole("button", { name: "Discard changes" }));
    await waitFor(() => expect((dialog as HTMLDialogElement).open).toBe(false));

    fireEvent.click(screen.getByRole("button", { name: "Edit Profile" }));
    await screen.findByRole("heading", { name: "Employment details" });
    const reopened = screen.getByRole("dialog", { name: "Employment details for Asha V" });
    fireEvent.click(await within(reopened).findByRole("tab", { name: /^Personal/ }));
    await within(reopened).findByLabelText("Date of birth");

    const unlockedCancel = new Event("cancel", { cancelable: true });
    fireEvent(reopened, unlockedCancel);
    expect(unlockedCancel.defaultPrevented).toBe(false);
    fireEvent.click(reopened);
    expect((reopened as HTMLDialogElement).open).toBe(false);
  });
});
