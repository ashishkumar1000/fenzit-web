import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { routes } from "../app/routes";
import type { MeData } from "../features/admin/adminMeLoader";
import { AdminMePage } from "./AdminMePage";
import { writeSession } from "../services/session";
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

  it("keeps the readable cards when a 200 carries no month or leave body", async () => {
    // An empty 200 is an error, not an empty month: the profile and the
    // attendance facts stay, and the two hollow sections are hidden rather
    // than drawn from undefined.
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
    expect(screen.queryByText("This month")).toBeNull();
    expect(screen.queryByText("My leave")).toBeNull();
  });

  it("degrades per card, not to a blank screen, when the endpoints fail", async () => {
    // The layout's /users/me keeps working so the section itself mounts;
    // every slice fails on its own and the attendance card shows its alert.
    setRespond((url) => (url.endsWith("/users/me") ? respondDefault(url) : jsonResponse({}, 500)));
    writeSession({ token: "tok-1", name: "Priya" });
    renderMe();
    expect(
      await screen.findByText(/Attendance could not load — it may not be enabled for you yet/),
    ).toBeInTheDocument();
    expect(screen.getAllByText("Priya Nair").length).toBeGreaterThanOrEqual(1);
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

  it("says it is retrying, then lands focus on the heading that came back", async () => {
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
    fireEvent.click(retry);

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Retrying…" })).toBeDisabled();
    });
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
});
