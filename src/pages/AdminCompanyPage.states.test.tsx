import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { routes } from "../app/routes";
import { writeSession } from "../services/session";
import { resetIdentityCacheForTests } from "../features/admin/identityCache";
import {
  clearApiBase,
  installFetchMock,
  jsonResponse,
  restoreFetchMock,
  setRespond,
  useApiBase,
} from "../testing/fetchMock";

// Overview states the main dashboard suite does not pin: a non-renewing plan
// hides Auto-renews, empty chart buckets render an honest empty dashboard,
// and a preset reload stands the dashboard skeleton in after the delay.

beforeAll(() => useApiBase());
afterAll(() => clearApiBase());

let subscription: Record<string, unknown>;
let reportDeferred: { promise: Promise<Response>; release: (r: Response) => void } | null;
let failCharts: boolean;

beforeEach(() => {
  subscription = { validUntil: "2027-01-31T00:00:00Z" };
  reportDeferred = null;
  failCharts = false;
  installFetchMock();
  setRespond(respondDefault);
  resetIdentityCacheForTests();
});

afterEach(() => {
  restoreFetchMock();
  resetIdentityCacheForTests();
  window.localStorage.clear();
  cleanup();
});

function baseReport(): Record<string, unknown> {
  return {
    range: { from: "2026-11-08", to: "2026-11-14" },
    headline: {
      employeeCreated: 0,
      employeeApproved: 0,
      employeeAutoApproved: 0,
      ownerCreated: 0,
    },
    pipeline: { pending: 0 },
    trend: { buckets: [], turnaroundEfficiency: null },
    workforce: { buckets: [] },
  };
}

function respondDefault(url: string): Response | Promise<Response> {
  if (url.endsWith("/users/me")) {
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
      subscription,
    });
  }
  if (url.includes("/job-reports/owner")) {
    if (reportDeferred !== null) return reportDeferred.promise;
    return failCharts ? jsonResponse({}, 500) : jsonResponse(baseReport());
  }
  if (url.includes("/attendance/trend")) {
    return failCharts ? jsonResponse({}, 500) : jsonResponse({ range: {}, days: [] });
  }
  throw new TypeError(`offline in tests: ${url}`);
}

function renderOverview() {
  writeSession({ token: "tok-1", name: "Ravi" });
  const router = createMemoryRouter(routes, { initialEntries: ["/admin/company"] });
  render(<RouterProvider router={router} />);
  return router;
}

describe("AdminCompanyPage: banner and empty chart states", () => {
  it("hides Auto-renews when the plan does not renew, keeping the billing cadence", async () => {
    subscription = {
      validUntil: "2027-01-31T00:00:00Z",
      planName: "Growth",
      billingCycle: "Monthly",
      autoRenews: false,
    };
    renderOverview();
    const banner = await screen.findByLabelText("Subscription");
    expect(within(banner).getByText(/Monthly Billing/)).toBeInTheDocument();
    expect(within(banner).queryByText(/Auto-renews/)).toBeNull();
    expect(within(banner).getByText("Growth Plan")).toBeInTheDocument();
  });

  it("renders honest empty charts when both reports carry zero buckets", async () => {
    renderOverview();
    expect(
      await screen.findByRole("heading", { name: "Employee Overview & Analytics" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Attendance Trend" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Jobs & Approvals" })).toBeInTheDocument();
    expect(screen.getByText("Total Employees (0)")).toBeInTheDocument();
    expect(screen.getByText("Tracked (0)")).toBeInTheDocument();
    expect(screen.getByText("Created by Empl. (0)")).toBeInTheDocument();
    expect(screen.getByText(/Active workforce rate:/).textContent).toContain("—");
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("AdminCompanyPage: a slow preset reload", () => {
  it("stands the dashboard skeleton in after the delay and restores the cards on arrival", async () => {
    // The cards are in their failed state so no canvas chart mounts in
    // happy-dom; the region skeleton is still the real DashSkeleton.
    failCharts = true;
    renderOverview();
    await screen.findByRole("heading", { name: "Employee Overview & Analytics" });

    let release: (r: Response) => void = () => {};
    reportDeferred = {
      promise: new Promise<Response>((resolve) => {
        release = resolve;
      }),
      release: (r) => release(r),
    };
    const workforceCard = screen
      .getByRole("heading", { name: "Employee Overview & Analytics" })
      .closest("article") as HTMLElement;
    fireEvent.click(within(workforceCard).getByRole("link", { name: "30 Days" }));

    await waitFor(
      () =>
        expect(screen.queryByRole("heading", { name: "Employee Overview & Analytics" })).toBeNull(),
      { timeout: 2000 },
    );
    // The old cards are gone while the dashboard skeleton's decorative
    // blocks occupy the region: 20 + 16 + 16 aria-hidden leaves.
    expect(screen.queryByRole("heading", { name: "Jobs & Approvals" })).toBeNull();
    const main = screen.getByRole("main");
    expect(main.querySelectorAll("[aria-hidden='true']").length).toBeGreaterThanOrEqual(52);
    expect(main.textContent).not.toContain("Employee Overview & Analytics");

    reportDeferred = null;
    release(jsonResponse(baseReport()));
    await waitFor(
      () =>
        expect(
          screen.getByRole("heading", { name: "Employee Overview & Analytics" }),
        ).toBeInTheDocument(),
      { timeout: 2500 },
    );
  });
});
