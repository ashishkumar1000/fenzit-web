import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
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

// Member-side jobs/activity gaps: rejected/description fallbacks, the
// truncated search copy, urgent priority, activity failure/retry/empty and a
// null-jobId row, the long-wait label, and the same-page loading line.

beforeAll(() => useApiBase());
afterAll(() => clearApiBase());

let jobs: Record<string, unknown>[];
let jobsMore: boolean;
let notifications: () => Response | Promise<Response>;
let report: () => Response | Promise<Response>;

beforeEach(() => {
  jobs = [job({ id: "j-1" })];
  jobsMore = false;
  notifications = () => jsonResponse({ data: [] });
  report = () => jsonResponse(reportBody());
  installFetchMock();
  setRespond(respondDefault);
});

afterEach(() => {
  restoreFetchMock();
  window.localStorage.clear();
  window.sessionStorage.clear();
  cleanup();
});

function page(data: unknown[], hasMore = false): Response {
  return jsonResponse({ data, nextCursor: hasMore ? "c-next" : null, hasMore });
}

function job(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: "j-1",
    jobNumber: "JB-2026-0008",
    status: "scheduled",
    priority: null,
    scheduledStart: "2026-11-12T03:30:00Z",
    currentStep: null,
    skill: { id: "s-1", name: "Pipe Leak Repair" },
    description: null,
    serviceLocation: "12 Nehru Road",
    completedAt: null,
    createdAt: "2026-11-12T02:00:00Z",
    decidedAt: null,
    rejectionReason: null,
    currentStepIndex: null,
    workflowTemplate: null,
    ...overrides,
  };
}

function reportBody(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    range: { from: "2026-10-16", to: "2026-11-14" },
    created: { created: 0, approved: 0, autoApproved: 0, rejected: 0, pending: 0, cancelled: 0 },
    approvalRate: null,
    averageMinutesToDecision: null,
    medianMinutesToDecision: null,
    assignedNow: 0,
    completedInRange: 0,
    rejectionReasons: [],
    rejectionReasonsTotal: 0,
    ...overrides,
  };
}

function respondDefault(url: string): Response | Promise<Response> {
  if (url.endsWith("/users/me")) {
    return jsonResponse({
      id: "u-emp",
      role: "employee",
      name: "Priya Nair",
      platformAdmin: false,
      email: null,
      countryCode: "+91",
      phoneNumber: "9876543210",
      employeeCode: "E-12",
      status: "active",
      canCreateJobs: false,
      jobApprovalRequired: true,
    });
  }
  if (url.includes("/jobs?scope=")) return page(jobs, jobsMore);
  if (url.includes("/approval-queue/mine")) return page([]);
  if (url.includes("/notifications")) return notifications();
  if (url.includes("/job-reports/employee")) return report();
  throw new TypeError(`offline in tests: ${url}`);
}

function renderJobs(entry = "/admin/company/jobs"): void {
  writeSession({ token: "tok-1", name: "Priya" });
  const router = createMemoryRouter(routes, { initialEntries: [entry] });
  render(<RouterProvider router={router} />);
}

describe("AdminJobsPage: member table fallbacks", () => {
  it("reads a rejected job with no description and no reason as No reason given, and keeps the location sub-line", async () => {
    jobs = [
      job({
        id: "j-rej",
        jobNumber: "JB-REJ",
        status: "rejected",
        description: null,
        rejectionReason: null,
        serviceLocation: "MG Road",
      }),
      job({
        id: "j-rej2",
        jobNumber: "JB-REJ2",
        status: "rejected",
        description: null,
        rejectionReason: "Bad work",
      }),
      job({ id: "j-loc", jobNumber: "JB-LOC", serviceLocation: "Camp Road" }),
    ];
    renderJobs();
    const heading = await screen.findByRole("heading", { name: "My Jobs" });
    const section = heading.closest("section") as HTMLElement;
    expect(within(section).getByText("No reason given.")).toBeInTheDocument();
    expect(within(section).getByText("Bad work")).toBeInTheDocument();
    expect(within(section).getByText("Camp Road")).toBeInTheDocument();
  });

  it("shows the truncated notice and the truncated-search empty line", async () => {
    jobsMore = true;
    jobs = [job({ id: "j-1", jobNumber: "JB-1" })];
    renderJobs();
    const heading = await screen.findByRole("heading", { name: "My Jobs" });
    const section = heading.closest("section") as HTMLElement;
    expect(
      within(section).getByText(
        "This list shows the latest jobs in each timeline. Older jobs are not listed here; use the status chips to narrow it.",
      ),
    ).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Search jobs"), { target: { value: "nowhere" } });
    expect(
      within(section).getByText("No jobs match your search in the jobs loaded here."),
    ).toBeInTheDocument();
  });

  it("marks an urgent priority job in the table", async () => {
    jobs = [job({ id: "j-urgent", jobNumber: "JB-URGENT", priority: "urgent" })];
    renderJobs();
    const heading = await screen.findByRole("heading", { name: "My Jobs" });
    const section = heading.closest("section") as HTMLElement;
    expect(within(section).getByText("Urgent")).toBeInTheDocument();
  });
});

describe("AdminJobsPage: member job activity states", () => {
  it("shows the failed alert, retries on Try Again, then renders the empty line", async () => {
    let fail = true;
    notifications = () => (fail ? jsonResponse({}) : jsonResponse({ data: [] }));
    renderJobs("/admin/company/jobs?tab=activity");
    expect(
      await screen.findByText("We could not load the latest job updates."),
    ).toBeInTheDocument();
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: "Try Again" }));
    expect(
      await screen.findByText("No job updates yet. New updates will appear here."),
    ).toBeInTheDocument();
    expect(screen.queryByText("We could not load the latest job updates.")).toBeNull();
  });

  it("renders a null-job row as text, and a non-array changed_fields edit without parentheses", async () => {
    notifications = () =>
      jsonResponse({
        data: [
          {
            id: "n-1",
            jobId: null,
            eventType: "job.edited",
            payload: { job_number: "JOB-9", changed_fields: "description" },
            readAt: null,
            createdAt: "2026-11-19T10:00:00+05:30",
          },
        ],
      });
    renderJobs("/admin/company/jobs?tab=activity");
    const text = await screen.findByText("JOB-9 was updated.");
    expect(text.closest("a")).toBeNull();
    expect(screen.queryByRole("link", { name: /JOB-9 was updated/ })).toBeNull();
  });
});

describe("AdminJobsPage: member report durations and loading line", () => {
  it("reads long waits in days and a null rate as an em dash", async () => {
    report = () =>
      jsonResponse(reportBody({ averageMinutesToDecision: 2880, medianMinutesToDecision: 3000 }));
    renderJobs("/admin/company/jobs?tab=report");
    expect(await screen.findByText("2 days")).toBeInTheDocument();
    expect(screen.getByText("2.1 days")).toBeInTheDocument();
    expect(screen.getByText("Approval Rate").nextElementSibling?.textContent).toBe("—");
  });

  it("shows the loading line while the same-page report navigation is pending", async () => {
    renderJobs("/admin/company/jobs?tab=report");
    await screen.findByText("My Job Activity");
    let release: (r: Response) => void = () => {};
    const pending = new Promise<Response>((resolve) => {
      release = resolve;
    });
    report = () => pending;
    const nav = screen.getByRole("navigation", { name: "Activity period" });
    fireEvent.click(within(nav).getByRole("link", { name: "Last 7 days" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Loading your job activity…");
    release(jsonResponse(reportBody()));
    await waitFor(() => expect(screen.queryByRole("status")).toBeNull());
  });
});
