import { afterEach, describe, expect, it } from "bun:test";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { ApprovalQueueSection } from "./ApprovalQueueSection";
import type { QueueState } from "./approvalLoaders";
import type { ApprovalQueueItem } from "./approvalApi";
import type { Slice } from "./slice";

// The approval queue section's own states that the page tests do not reach:
// the section-level and queue-level failed reads with their same-address
// retry, the URL-writing employee/age filters, the same-page updating cue
// while a filtered read is in flight, and a row with no scheduled start.

afterEach(cleanup);

function queueRow(overrides: Partial<ApprovalQueueItem> = {}): ApprovalQueueItem {
  return {
    id: "j1",
    jobNumber: "JOB-1",
    submittedAt: "2026-11-13T05:30:00Z",
    ageHours: 26,
    employee: { id: "u-emp", name: "Priya Nair" },
    customerName: "Sharma Traders",
    description: null,
    scheduledStart: null,
    ...overrides,
  };
}

function queueState(overrides: Partial<QueueState> = {}): QueueState {
  return {
    state: "ok",
    filters: { employeeId: "", olderThanHours: null },
    queue: {
      ok: true,
      data: { data: [queueRow()], nextCursor: null, hasMore: false },
    },
    members: {
      ok: true,
      data: [
        { id: "u-emp", name: "Priya Nair", role: "employee" },
        { id: "u-owner", name: "Ravi Kumar", role: "company_admin" },
      ],
    },
    edit: null,
    editId: null,
    ...overrides,
  };
}

function renderSection(
  data: Slice<QueueState>,
  options: { entry?: string; loader?: () => null | Promise<null> } = {},
) {
  const router = createMemoryRouter(
    [
      {
        path: "/admin/company/jobs",
        element: <ApprovalQueueSection data={data} basePath="/admin/company/jobs" />,
        loader: options.loader,
        HydrateFallback: () => null,
      },
    ],
    { initialEntries: [options.entry ?? "/admin/company/jobs?tab=approval"] },
  );
  render(<RouterProvider router={router} />);
  return router;
}

describe("ApprovalQueueSection: failed reads", () => {
  it("shows the section-level failure with a same-address retry link", () => {
    renderSection({ ok: false }, { entry: "/admin/company/jobs?tab=approval&olderThan=24" });
    expect(
      screen.getByRole("heading", { level: 2, name: "Jobs Waiting for Approval" }),
    ).toBeInTheDocument();
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("We could not load the jobs waiting for approval.");
    const retry = screen.getByRole("link", { name: "Try Again" });
    expect(retry).toHaveAttribute("href", "/admin/company/jobs?tab=approval&olderThan=24");
    expect(screen.queryByRole("heading", { level: 2, name: "Filter" })).toBeNull();
  });

  it("keeps the filter bar but shows the queue failure with its retry", () => {
    const data = queueState({ queue: { ok: false } });
    renderSection({ ok: true, data }, { entry: "/admin/company/jobs?edit=j9" });
    expect(screen.getByRole("heading", { level: 2, name: "Filter" })).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "We could not load the jobs waiting for approval.",
    );
    expect(screen.getByRole("link", { name: "Try Again" })).toHaveAttribute(
      "href",
      "/admin/company/jobs?edit=j9",
    );
    expect(screen.queryByText("JOB-1")).toBeNull();
  });
});

describe("ApprovalQueueSection: filters write the address", () => {
  it("lists only employee members, and writes or clears employeeId", async () => {
    const router = renderSection({ ok: true, data: queueState() });
    await screen.findByText(/JOB-1/);
    const employee = screen.getByLabelText("Employee") as HTMLSelectElement;
    const options = Array.from(employee.options).map((option) => option.textContent);
    expect(options).toEqual(["All Employees", "Priya Nair"]);
    expect(employee.value).toBe("");

    fireEvent.change(employee, { target: { value: "u-emp" } });
    await waitFor(() =>
      expect(new URLSearchParams(router.state.location.search).get("employeeId")).toBe("u-emp"),
    );
    fireEvent.change(employee, { target: { value: "" } });
    await waitFor(() =>
      expect(new URLSearchParams(router.state.location.search).get("employeeId")).toBeNull(),
    );
  });

  it("offers the age choices and writes or clears olderThan", async () => {
    const router = renderSection({ ok: true, data: queueState() });
    await screen.findByText(/JOB-1/);
    const age = screen.getByLabelText("How Long Ago Was the Job Submitted?") as HTMLSelectElement;
    expect(Array.from(age.options).map((option) => option.textContent)).toEqual([
      "Any Time",
      "More Than 24 Hours Ago",
      "More Than 3 Days Ago",
      "More Than 7 Days Ago",
    ]);

    fireEvent.change(age, { target: { value: "72" } });
    await waitFor(() =>
      expect(new URLSearchParams(router.state.location.search).get("olderThan")).toBe("72"),
    );
    fireEvent.change(age, { target: { value: "" } });
    await waitFor(() =>
      expect(new URLSearchParams(router.state.location.search).get("olderThan")).toBeNull(),
    );
  });
});

describe("ApprovalQueueSection: same-page updates and row fallbacks", () => {
  it("says Updating the list… while a filtered read is in flight, then clears it", async () => {
    let release: () => void = () => {};
    let calls = 0;
    const loader = (): null | Promise<null> => {
      calls += 1;
      if (calls === 1) return null;
      return new Promise<null>((resolve) => {
        release = () => resolve(null);
      });
    };
    const data = queueState({
      queue: { ok: true, data: { data: [queueRow()], nextCursor: null, hasMore: false } },
    });
    renderSection({ ok: true, data }, { loader });
    await screen.findByText(/JOB-1/);
    const row = screen.getByText(/JOB-1/).closest("li") as HTMLElement;
    expect(row.textContent).not.toContain("scheduled");
    expect(screen.getByText("1 Job Waiting")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Employee"), { target: { value: "u-emp" } });
    expect(await screen.findByRole("status")).toHaveTextContent("Updating the list…");
    expect(screen.getByText(/JOB-1/)).toBeInTheDocument();
    await act(async () => {
      release();
    });
    await waitFor(() => expect(screen.queryByRole("status")).toBeNull());
  });
});
