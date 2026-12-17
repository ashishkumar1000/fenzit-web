import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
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

// Job detail states beyond the happy path: missing people/skills, notes,
// empty workflow/updates/photos, a broken photo link, step requirements and
// the event-label fallbacks.

beforeAll(() => useApiBase());
afterAll(() => clearApiBase());

const WAIT = { timeout: 5000 } as const;
let detailBody: Record<string, unknown>;

beforeEach(() => {
  detailBody = fixture();
  resetToastsForTests();
  installFetchMock();
  setRespond(respondDefault);
});

afterEach(() => {
  restoreFetchMock();
  window.localStorage.clear();
  window.sessionStorage.clear();
  cleanup();
  resetToastsForTests();
});

function respondDefault(url: string): Response {
  if (url.endsWith("/users/me")) {
    return jsonResponse({
      id: "u-owner",
      role: "company_admin",
      name: "Ravi Kumar",
      platformAdmin: false,
    });
  }
  if (/\/api\/v1\/jobs\/j\d+$/.test(url)) return jsonResponse(detailBody);
  throw new TypeError(`offline in tests: ${url}`);
}

function step(
  key: string,
  label: string,
  over: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    key,
    label,
    requiresPhoto: false,
    requiresSignature: false,
    setsStatus: null,
    ...over,
  };
}

function fixture(): Record<string, unknown> {
  return {
    id: "j1",
    jobNumber: "JB-2026-0001",
    status: "in_progress",
    priority: "normal",
    serviceLocation: "12 Nehru Road",
    scheduledStart: "2026-11-12T03:30:00Z",
    scheduledEnd: null,
    completedAt: null,
    description: "AC service",
    notesForTechnician: "Bring the ladder",
    decidedAt: null,
    rejectionReason: null,
    createdAt: "2026-11-12T02:00:00Z",
    currentStepIndex: 1,
    skill: null,
    technician: null,
    customer: null,
    activityLog: [
      { id: "l-1", eventType: "step_arrived", actorName: null, createdAt: "2026-11-12T04:00:00Z" },
      { id: "l-2", eventType: "note_added", actorName: "Ravi", createdAt: "2026-11-12T05:00:00Z" },
    ],
    attachments: [],
    workflowTemplate: {
      version: 2,
      steps: [
        step("arrived", "Arrived", { requiresPhoto: true }),
        step("work", "Work done", { requiresPhoto: true, requiresSignature: true }),
        step("", ""),
      ],
    },
  };
}

function renderDetail(): void {
  writeSession({ token: "tok-1", name: "Ravi" });
  const router = createMemoryRouter(routes, { initialEntries: ["/admin/company/jobs/j1"] });
  render(<RouterProvider router={router} />);
}

describe("AdminJobDetailPage: missing people and notes", () => {
  it("shows em dashes for missing customer, employee and skill, and keeps the notes row", async () => {
    renderDetail();
    const heading = await screen.findByRole("heading", { name: "JB-2026-0001" }, WAIT);
    const facts = heading.closest("section") as HTMLElement;
    const valueFor = (label: string): string => {
      const dt = within(facts).getByText(label, { selector: "dt" });
      return dt.parentElement?.querySelector("dd")?.textContent ?? "";
    };
    expect(valueFor("Customer")).toBe("—");
    expect(valueFor("Employee")).toBe("—");
    expect(valueFor("Work Type")).toBe("—");
    expect(valueFor("Notes for Employee")).toBe("Bring the ladder");
  });
});

describe("AdminJobDetailPage: people without phone numbers", () => {
  it("keeps the names and omits the phone suffix when a customer or employee has no number", async () => {
    detailBody = {
      ...fixture(),
      technician: { id: "u-2", name: null, countryCode: "+91", phoneNumber: null, skills: [] },
      customer: { id: "c-1", name: "Sharma Traders", countryCode: null, phoneNumber: null },
    };
    renderDetail();
    const heading = await screen.findByRole("heading", { name: "JB-2026-0001" }, WAIT);
    const facts = heading.closest("section") as HTMLElement;
    const valueFor = (label: string): string => {
      const dt = within(facts).getByText(label, { selector: "dt" });
      return dt.parentElement?.querySelector("dd")?.textContent ?? "";
    };
    expect(valueFor("Customer")).toBe("Sharma Traders");
    expect(valueFor("Employee")).toBe("No Name.");
  });
});

describe("AdminJobDetailPage: workflow and event labels", () => {
  it("marks earlier steps done, the current step current, and labels each requirement", async () => {
    renderDetail();
    const workflow = (await screen.findByText("Work done", undefined, WAIT)).closest(
      "section",
    ) as HTMLElement;
    const steps = within(workflow).getAllByRole("listitem");
    expect(steps[0]?.getAttribute("data-state")).toBe("done");
    expect(steps[1]?.getAttribute("data-state")).toBe("current");
    expect(steps[2]?.getAttribute("data-state")).toBe("upcoming");
    expect(steps[1]?.textContent).toContain("Photo Required");
    expect(steps[1]?.textContent).toContain("Signature Required");
    expect(steps[1]?.textContent).toContain("Current Step");
    expect(steps[0]?.textContent).toContain("Completed");
    expect(steps).toHaveLength(3);
  });

  it("humanises a step_ and an unknown event type in the timeline", async () => {
    renderDetail();
    expect(await screen.findByText("Note added", undefined, WAIT)).toBeInTheDocument();
    expect(screen.getAllByText("Arrived")).toHaveLength(2);
  });
});

describe("AdminJobDetailPage: no steps, updates or photos", () => {
  it("says each section is empty instead of leaving a blank card", async () => {
    detailBody = {
      ...fixture(),
      workflowTemplate: null,
      activityLog: [],
      attachments: [],
    };
    renderDetail();
    expect(
      await screen.findByText("No steps have been added to this job.", undefined, WAIT),
    ).toBeInTheDocument();
    expect(screen.getByText("No updates have been recorded for this job yet.")).toBeInTheDocument();
    expect(
      screen.getByText("No photos uploaded yet. Employees can upload job photos from their app."),
    ).toBeInTheDocument();
  });
});

describe("AdminJobDetailPage: a broken attachment link", () => {
  it("replaces a failed photo with the unavailable tile, keeping its caption", async () => {
    detailBody = {
      ...fixture(),
      attachments: [
        {
          id: "a1",
          type: "photo",
          url: "https://files.test/dead.jpg",
          createdAt: "2026-11-12T08:00:00Z",
        },
      ],
    };
    renderDetail();
    const img = await screen.findByAltText(/JB-2026-0001 photo from/, undefined, WAIT);
    fireEvent.error(img);
    expect(screen.getByText("Image Not Available.")).toBeInTheDocument();
    expect(screen.getByText(/Photo –/)).toBeInTheDocument();
  });
});
