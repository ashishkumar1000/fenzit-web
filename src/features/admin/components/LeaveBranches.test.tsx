import { describe, expect, it } from "bun:test";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import type { ReactElement } from "react";
import type { LeaveRow } from "../companyApi";
import type { LeaveBalanceRow, LeaveCoverage } from "../leaveApi";
import type { LeaveActionResult } from "../leaveLoaders";
import { LeaveRequestsTab } from "./LeaveRequestsTab";
import { LeaveDayModal } from "./LeaveDayModal";
import { LeaveCalendarGrid } from "./LeaveCalendarGrid";
import { LeaveRequestActions } from "./LeaveRequestActions";

function row(
  overrides: Partial<LeaveRow> & Pick<LeaveRow, "id" | "startDate" | "endDate">,
): LeaveRow {
  return {
    employeeId: `u-${overrides.id}`,
    employeeName: "Asha V",
    employeeCode: "EMP-001",
    part: "full_day",
    reason: "",
    createdAt: "2026-11-10T12:00:00.000Z",
    status: "pending",
    workingDays: 1,
    totalDays: 1,
    dates: [{ date: overrides.startDate, state: "approved" }],
    ...overrides,
  };
}

function renderRoute(ui: ReactElement, result?: LeaveActionResult) {
  const router = createMemoryRouter(
    [
      {
        path: "/",
        element: ui,
        action: async () => result ?? { kind: "save-type", state: "done" },
      },
    ],
    { initialEntries: ["/"] },
  );
  render(<RouterProvider router={router} />);
}

function renderRouteWithAction(ui: ReactElement, action: () => Promise<LeaveActionResult>) {
  const router = createMemoryRouter([{ path: "/", element: ui, action }], {
    initialEntries: ["/"],
  });
  render(<RouterProvider router={router} />);
}

/** A route whose first loader read settles immediately, then holds the
 *  post-action revalidation open — the real window where an error result is
 *  already on screen while the shared fetcher is still busy. */
function renderRouteWithHeldRevalidation(ui: ReactElement, result: LeaveActionResult) {
  let release: () => void = () => {};
  let reads = 0;
  const router = createMemoryRouter(
    [
      {
        path: "/",
        element: ui,
        loader: () => {
          reads += 1;
          if (reads === 1) return null;
          return new Promise<null>((resolve) => {
            release = () => resolve(null);
          });
        },
        action: async () => result,
      },
    ],
    { initialEntries: ["/"] },
  );
  render(<RouterProvider router={router} />);
  return {
    releaseRevalidation: () => release(),
    loaderReads: () => reads,
  };
}

const balance = (overrides: Partial<LeaveBalanceRow> = {}): LeaveBalanceRow => ({
  typeId: "t-earned",
  code: "earned",
  name: "Earned Leave",
  accrualMode: "monthly",
  accrualDays: 1,
  enabled: true,
  credits: 0,
  accrued: 5,
  carryForward: 0,
  consumed: 1,
  remaining: 4,
  ...overrides,
});

const coverage = (overrides: Partial<LeaveCoverage> = {}): LeaveCoverage => ({
  officeName: null,
  availableCount: 0,
  onDutyName: null,
  ...overrides,
});

describe("LeaveRequestsTab: empty, legacy and half-day states", () => {
  const baseProps = {
    status: "all" as const,
    q: "",
    month: "",
    cursor: "",
    selected: "",
    counts: null,
    hasMore: false,
    nextCursor: null,
  };

  it("shows the filtered-empty line and hides the pager when the page is empty", () => {
    renderRoute(
      <LeaveRequestsTab
        {...baseProps}
        page={{ data: [], nextCursor: null, hasMore: false }}
        selection={null}
      />,
    );

    expect(
      screen.getByText("No requests match — try another month, search or state."),
    ).toBeTruthy();
    expect(screen.queryByText("Up to 20 at a time.")).toBeNull();
  });

  it("shows an untyped half-day request with no availability and an untyped balance note", () => {
    const legacy = row({
      id: "r-legacy",
      startDate: "2026-11-17",
      endDate: "2026-11-17",
      part: "first_half",
      workingDays: 1,
      dates: [],
    });
    renderRoute(
      <LeaveRequestsTab
        {...baseProps}
        selected="r-legacy"
        page={{ data: [legacy], nextCursor: null, hasMore: false }}
        selection={{ request: legacy, balances: [], coverage: coverage() }}
      />,
    );

    const card = screen.getByRole("complementary", { name: "Request details" });
    expect(within(card).getByText("Untyped — reads as paid")).toBeTruthy();
    expect(within(card).getByText(/First half/)).toBeTruthy();
    expect(within(card).queryByLabelText("Days, one by one")).toBeNull();
    expect(within(card).getByText("No leave type set — this request reads as paid.")).toBeTruthy();
    expect(
      within(card).getByText("No one else is available across the company for these dates."),
    ).toBeTruthy();
  });

  it("names a second-half part and shows no decision controls for a decided request", () => {
    const decided = row({
      id: "r-revoked",
      startDate: "2026-11-17",
      endDate: "2026-11-17",
      part: "second_half",
      status: "revoked",
      reason: "Changed plans",
    });
    renderRoute(
      <LeaveRequestsTab
        {...baseProps}
        page={{ data: [decided], nextCursor: null, hasMore: false }}
        selection={{
          request: decided,
          balances: [balance()],
          coverage: coverage({ officeName: "MG Road", availableCount: 2, onDutyName: "Priya" }),
        }}
      />,
    );

    const card = screen.getByRole("complementary", { name: "Request details" });
    expect(within(card).getByText(/Second half/)).toBeTruthy();
    expect(within(card).queryByRole("button", { name: "Approve Request" })).toBeNull();
    expect(within(card).queryByRole("button", { name: "Decline Request" })).toBeNull();
    expect(within(card).queryByRole("button", { name: "Revoke" })).toBeNull();
  });

  it("shows a decisive busy state on the clicked button and disables both while pending", async () => {
    const pending = row({ id: "r-busy", startDate: "2026-11-17", endDate: "2026-11-17" });
    let resolveAction: (value: LeaveActionResult) => void = () => {};
    const actionPromise = new Promise<LeaveActionResult>((resolve) => {
      resolveAction = resolve;
    });
    renderRouteWithAction(
      <LeaveRequestsTab
        status="all"
        q=""
        month=""
        cursor=""
        selected="r-busy"
        counts={null}
        hasMore={false}
        nextCursor={null}
        page={{ data: [pending], nextCursor: null, hasMore: false }}
        selection={{ request: pending, balances: [balance()], coverage: coverage() }}
      />,
      () => actionPromise,
    );
    const card = screen.getByRole("complementary", { name: "Request details" });
    const approve = within(card).getByRole("button", { name: "Approve Request" });
    fireEvent.click(approve);
    await waitFor(() => {
      expect(within(card).getByRole("button", { name: /Approving…/ })).toBeDisabled();
    });
    expect(within(card).getByRole("button", { name: "Decline Request" })).toBeDisabled();
    expect(card.querySelector("form")?.getAttribute("aria-busy")).toBe("true");
    expect(
      within(card)
        .getByRole("button", { name: /Approving…/ })
        .getAttribute("aria-busy"),
    ).toBe("true");
    expect(
      within(card).getByRole("button", { name: "Decline Request" }).getAttribute("aria-busy"),
    ).toBeNull();
    resolveAction({ kind: "approve", state: "done" });
    await waitFor(() => {
      expect(within(card).getByRole("button", { name: "Approve Request" })).toBeEnabled();
    });
    expect(within(card).getByRole("button", { name: "Decline Request" })).toBeEnabled();
  });

  it("shows a decisive busy state on Decline while the other button sleeps", async () => {
    const pending = row({ id: "r-decline-busy", startDate: "2026-11-17", endDate: "2026-11-17" });
    let resolveAction: (value: LeaveActionResult) => void = () => {};
    const actionPromise = new Promise<LeaveActionResult>((resolve) => {
      resolveAction = resolve;
    });
    renderRouteWithAction(
      <LeaveRequestsTab
        status="all"
        q=""
        month=""
        cursor=""
        selected="r-decline-busy"
        counts={null}
        hasMore={false}
        nextCursor={null}
        page={{ data: [pending], nextCursor: null, hasMore: false }}
        selection={{ request: pending, balances: [balance()], coverage: coverage() }}
      />,
      () => actionPromise,
    );
    const card = screen.getByRole("complementary", { name: "Request details" });
    fireEvent.click(within(card).getByRole("button", { name: "Decline Request" }));
    await waitFor(() => {
      expect(within(card).getByRole("button", { name: /Declining…/ })).toBeDisabled();
    });
    const declining = within(card).getByRole("button", { name: /Declining…/ });
    expect(declining.getAttribute("aria-busy")).toBe("true");
    const approve = within(card).getByRole("button", { name: "Approve Request" });
    expect(approve).toBeDisabled();
    expect(approve.getAttribute("aria-busy")).toBeNull();
    expect(card.querySelector("form")?.getAttribute("aria-busy")).toBe("true");
    resolveAction({ kind: "reject", state: "done" });
    await waitFor(() => {
      expect(within(card).getByRole("button", { name: "Decline Request" })).toBeEnabled();
    });
    expect(within(card).getByRole("button", { name: "Approve Request" })).toBeEnabled();
  });

  it("shows a declined decision's error inline while the request stays open", async () => {
    const pending = row({ id: "r-pending", startDate: "2026-11-17", endDate: "2026-11-17" });
    renderRoute(
      <LeaveRequestsTab
        {...baseProps}
        page={{ data: [pending], nextCursor: null, hasMore: false }}
        selection={{ request: pending, balances: [balance()], coverage: coverage() }}
      />,
      {
        kind: "approve",
        state: "error",
        message: "That request is no longer waiting for a decision. The list has been refreshed.",
      },
    );

    const note = screen.getByRole("textbox", { name: "Decision note (optional)" });
    fireEvent.click(screen.getByRole("button", { name: "Approve Request" }));
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe(
      "That request is no longer waiting for a decision. The list has been refreshed.",
    );
    await waitFor(() => expect(document.activeElement).toBe(note));
    expect(note.getAttribute("aria-invalid")).toBe("true");
    expect(note).toHaveAccessibleDescription(
      "The employee sees this note with your decision. That request is no longer waiting for a decision. The list has been refreshed.",
    );
    expect(note.getAttribute("aria-describedby")?.split(" ")).toContain(alert.id);
  });

  it("focuses the decision note once a failed action's revalidation settles", async () => {
    const pending = row({ id: "r-slow-pending", startDate: "2026-11-17", endDate: "2026-11-17" });
    const route = renderRouteWithHeldRevalidation(
      <LeaveRequestsTab
        {...baseProps}
        page={{ data: [pending], nextCursor: null, hasMore: false }}
        selection={{ request: pending, balances: [balance()], coverage: coverage() }}
      />,
      {
        kind: "approve",
        state: "error",
        message: "Something went wrong. Please try again in a few moments.",
      },
    );

    const note = await screen.findByRole("textbox", { name: "Decision note (optional)" });
    fireEvent.click(screen.getByRole("button", { name: "Approve Request" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Something went wrong. Please try again in a few moments.",
    );
    // The result is already on screen, but the note is still disabled while
    // the shared fetcher revalidates — a focus attempt now would be ignored.
    expect(route.loaderReads()).toBe(2);
    expect(note).toBeDisabled();
    expect(document.activeElement).not.toBe(note);
    route.releaseRevalidation();
    await waitFor(() => expect(note).toBeEnabled());
    await waitFor(() => expect(document.activeElement).toBe(note));
    expect(note.getAttribute("aria-invalid")).toBe("true");
  });
});

describe("LeaveRequestActions: revoke refusal stays in the dialog", () => {
  it("shows the stale-revoke copy inside the still-open dialog", async () => {
    const approved = row({
      id: "r-approved",
      startDate: "2026-11-17",
      endDate: "2026-11-17",
      status: "approved",
    });
    renderRoute(<LeaveRequestActions request={approved} />, {
      kind: "revoke",
      state: "error",
      message: "Only leave that has not started yet can be revoked.",
    });

    fireEvent.click(screen.getByRole("button", { name: "Revoke" }));
    const dialog = screen.getByRole("dialog");
    fireEvent.change(within(dialog).getByRole("textbox"), { target: { value: "Stale" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Revoke leave" }));

    const alert = await within(dialog).findByRole("alert");
    expect(alert.textContent).toBe("Only leave that has not started yet can be revoked.");
  });
});

describe("LeaveDayModal: untyped crowd, search and empty filter result", () => {
  const person = (id: string, overrides: Partial<LeaveRow> = {}): LeaveRow =>
    row({
      id,
      startDate: "2026-11-16",
      endDate: "2026-11-18",
      employeeName: `Person ${id}`,
      employeeCode: `EMP-${id}`,
      workingDays: 3,
      totalDays: 3,
      dates: [
        { date: "2026-11-16", state: "approved" },
        { date: "2026-11-18", state: "approved" },
      ],
      ...overrides,
    });

  it("renders an untyped crowd with search but no type pills, and filters by name", () => {
    const asha = person("1", { employeeName: "Asha V", employeeCode: undefined });
    const others = [
      person("2"),
      person("3"),
      person("4", { dates: [{ date: "2026-11-16", state: "approved" }] }),
    ];
    const byDate = new Map<string, LeaveRow[]>([["2026-11-17", [asha, ...others]]]);
    render(<LeaveDayModal date="2026-11-17" byDate={byDate} today="2026-11-16" close={() => {}} />);

    expect(screen.queryByRole("group", { name: "Filter by leave type" })).toBeNull();
    // No person has a type, no code for Asha and none has a reason.
    expect(screen.queryByText(/Earned Leave/)).toBeNull();
    expect(screen.queryByText("EMP-001")).toBeNull();
    const search = screen.getByLabelText("Search people away this day");

    fireEvent.change(search, { target: { value: "zzz" } });
    expect(screen.getByText("No one matches the filters.")).toBeTruthy();

    fireEvent.change(search, { target: { value: "Asha" } });
    const list = screen.getByRole("list");
    expect(within(list).getAllByRole("listitem")).toHaveLength(1);
    expect(within(list).getByText("Asha V")).toBeTruthy();
    // The viewed day is not one of this request's dates, so no day line.
    expect(screen.queryByText(/^Day \d/)).toBeNull();
  });
});

describe("LeaveCalendarGrid: untyped note and crowd overflow", () => {
  it("shows a lone untyped person's day note and a +more line for a crowd", () => {
    const lone = row({
      id: "r-lone",
      employeeName: "Asha V",
      startDate: "2026-12-02",
      endDate: "2026-12-04",
      workingDays: 3,
      totalDays: 3,
      dates: [
        { date: "2026-12-02", state: "approved" },
        { date: "2026-12-03", state: "approved" },
        { date: "2026-12-04", state: "approved" },
      ],
    });
    const crowd = ["r-c1", "r-c2", "r-c3"].map((id) =>
      row({ id, employeeName: `Person ${id}`, startDate: "2026-12-10", endDate: "2026-12-10" }),
    );
    const byDate = new Map<string, LeaveRow[]>([
      ["2026-12-02", [lone]],
      ["2026-12-10", crowd],
    ]);
    render(
      <LeaveCalendarGrid
        month="2026-12"
        byDate={byDate}
        holidayNames={new Map()}
        today="2026-12-01"
        openDay={() => {}}
      />,
    );

    expect(screen.getByTitle("Asha V (Day 1)")).toBeTruthy();
    expect(screen.getByText("+1 more")).toBeTruthy();
  });
});

describe("LeaveRequestsTab: an unknown part prints its raw value", () => {
  it("shows a non-standard part word verbatim", () => {
    const odd = row({
      id: "r-odd",
      startDate: "2026-11-17",
      endDate: "2026-11-17",
      part: "early_shift",
      status: "rejected",
    });
    renderRoute(
      <LeaveRequestsTab
        status="all"
        q=""
        month=""
        cursor=""
        selected="r-odd"
        counts={null}
        page={{ data: [odd], nextCursor: null, hasMore: false }}
        selection={{ request: odd, balances: [], coverage: coverage() }}
        hasMore={false}
        nextCursor={null}
      />,
    );
    expect(screen.getByText(/early_shift/)).toBeTruthy();
  });
});
