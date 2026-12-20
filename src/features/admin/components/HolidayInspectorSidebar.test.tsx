import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { useState } from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import type { HolidayImpact, HolidayOverview, HolidayRow } from "../companyApi";
import type { HolidayActionResult } from "../holidayLoaders";
import { HolidayInspectorSidebar } from "./HolidayInspectorSidebar";

let restoreShowModal = (): void => undefined;

beforeEach(() => {
  const original = HTMLDialogElement.prototype.showModal;
  HTMLDialogElement.prototype.showModal = function showModal() {
    this.setAttribute("open", "");
  };
  restoreShowModal = () => {
    HTMLDialogElement.prototype.showModal = original;
  };
});

/**
 * The schedule page's inspector sidebar: the pieces that must never silently
 * go wrong are pinned here — the real leave/office facts it reads, the
 * wording for a plain working day, Edit / Close wiring, and the single
 * inline confirm that is the only path to a delete.
 */

const OFFICES = [
  { officeId: "o-1", name: "Head Office", staffCount: 12 },
  { officeId: "o-2", name: "Branch Office", staffCount: 3 },
];

const CHRISTMAS: HolidayRow = {
  id: "h-1",
  date: "2026-12-25",
  name: "Christmas",
  description: "Winter holiday",
  scope: "all",
  officeIds: [],
  employeesOff: 15,
};

const NEW_YEAR_AFTER: HolidayRow = {
  id: "h-2",
  date: "2026-12-31",
  name: "New Year's Eve",
  scope: "all",
  officeIds: [],
};

const OVERVIEW: HolidayOverview = {
  year: "2026",
  holidays: [
    CHRISTMAS,
    NEW_YEAR_AFTER,
    {
      id: "h-0",
      date: "2026-12-20",
      name: "Earlier Holiday",
      scope: "all",
      officeIds: [],
    },
  ],
  offices: OFFICES,
  unassignedCount: 2,
  weeklyOffDefaults: [],
};

const HOLIDAY_IMPACT: HolidayImpact = {
  date: "2026-12-25",
  holiday: CHRISTMAS,
  affectedEmployees: [{ employeeId: "e-1", employeeName: "Amit Sharma", avatarUrl: null }],
  approvedLeaveCount: 3,
  trackedCount: 12,
  perOffice: [
    { officeId: "o-1", name: "Head Office", staffCount: 12, closed: true },
    { officeId: "o-2", name: "Branch Office", staffCount: 3, closed: false },
  ],
  unassignedCount: 2,
};

const PLAIN_IMPACT: HolidayImpact = {
  date: "2026-12-25",
  holiday: null,
  affectedEmployees: [],
  approvedLeaveCount: 5,
  trackedCount: 3,
  perOffice: [
    { officeId: "o-1", name: "Head Office", staffCount: 12, closed: false },
    { officeId: "o-2", name: "Branch Office", staffCount: 3, closed: false },
  ],
  unassignedCount: 2,
};

function renderInspector({
  inspect = HOLIDAY_IMPACT,
  overview = OVERVIEW,
  action = () => ({ kind: "remove", state: "done" }) as HolidayActionResult,
}: {
  inspect?: HolidayImpact;
  overview?: HolidayOverview;
  action?: (form: FormData) => HolidayActionResult | Promise<HolidayActionResult>;
} = {}) {
  const closes: number[] = [];
  const edits: HolidayRow[] = [];
  const methods: string[] = [];
  const router = createMemoryRouter(
    [
      {
        path: "/",
        element: (
          <HolidayInspectorSidebar
            inspect={inspect}
            overview={overview}
            onClose={() => closes.push(1)}
            onEdit={(holiday) => edits.push(holiday)}
          />
        ),
        action: async ({ request }) => {
          methods.push(request.method);
          return action(await request.formData());
        },
      },
    ],
    { initialEntries: ["/"] },
  );
  render(<RouterProvider router={router} />);
  return { closes, edits, methods };
}

afterEach(() => {
  restoreShowModal();
  cleanup();
});

describe("HolidayInspectorSidebar: a holiday's facts and actions", () => {
  it("reads the holiday, leave overlap, closed offices and next break; wires Edit and Close", () => {
    const { closes, edits } = renderInspector();
    const dialog = screen.getByRole("dialog", { name: "Holiday inspector" });
    expect(dialog).toHaveAttribute("open");
    expect(screen.getByText("● Official Holiday")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 2, name: "Friday, 25 Dec 2026" }),
    ).toBeInTheDocument();
    expect(screen.getByText("● Christmas")).toBeInTheDocument();
    expect(screen.getByText("Day off for all offices")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 3, name: "Christmas" })).toBeInTheDocument();
    expect(screen.getByText("● Holiday")).toBeInTheDocument();
    expect(screen.getByText("Winter holiday")).toBeInTheDocument();
    expect(screen.getByText(/Paid holiday — All Offices/)).toBeInTheDocument();

    expect(screen.getByText("3 out of 12 employees are on leave")).toBeInTheDocument();
    const leaveBar = screen.getByRole("img", {
      name: "3 of 12 employees on approved leave",
    });
    expect((leaveBar.firstElementChild as HTMLElement).style.width).toBe("25%");
    expect(screen.queryByText(/at work as usual/)).toBeNull();

    const headChip = screen.getByText(/Head Office/).closest("span");
    expect(headChip?.textContent).toContain("(12 staff)");
    expect(screen.queryByText(/Branch Office \(3 staff\)/)).toBeNull();
    const wfhChip = screen.getByText(/Work from Home staff/).closest("span");
    expect(wfhChip?.textContent).toContain("(2 staff)");

    expect(screen.getByRole("heading", { name: "Next upcoming holiday" })).toBeInTheDocument();
    expect(screen.getByText("New Year's Eve")).toBeInTheDocument();
    expect(screen.getByText("31")).toBeInTheDocument();
    expect(screen.getByText("Thursday, Dec · Holiday")).toBeInTheDocument();
    expect(screen.queryByText("Earlier Holiday")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Edit" }));
    fireEvent.click(screen.getByRole("button", { name: "Edit Holiday Details" }));
    expect(edits.map((holiday) => holiday.id)).toEqual(["h-1", "h-1"]);

    fireEvent.click(screen.getByRole("button", { name: "Close inspector" }));
    expect(closes).toHaveLength(1);
  });

  it("closes once on a native close event (Esc) without double-firing", () => {
    const { closes } = renderInspector();
    const dialog = screen.getByRole("dialog", { name: "Holiday inspector" });
    fireEvent(dialog, new Event("close"));
    expect(closes).toHaveLength(1);
    fireEvent(dialog, new Event("close"));
    expect(closes).toHaveLength(1);
  });

  it("keeps unassigned staff working on a scoped holiday and allows an empty closed list", () => {
    const scoped: HolidayRow = {
      id: "h-3",
      date: "2026-12-24",
      name: "Branch Day",
      description: null,
      scope: "offices",
      officeIds: ["o-2"],
    };
    const impact: HolidayImpact = {
      ...HOLIDAY_IMPACT,
      date: "2026-12-25",
      holiday: scoped,
      perOffice: [
        { officeId: "o-1", name: "Head Office", staffCount: 12, closed: false },
        { officeId: "o-2", name: "Branch Office", staffCount: 3, closed: false },
      ],
    };
    const { edits } = renderInspector({
      inspect: impact,
      overview: { ...OVERVIEW, holidays: [scoped] },
    });

    expect(screen.getByText("Day off for Branch Office")).toBeInTheDocument();
    expect(screen.getByText(/Thursday, 24 Dec 2026 — Branch Office/)).toBeInTheDocument();
    expect(screen.getByText("All offices open.")).toBeInTheDocument();
    expect(screen.queryByText(/Work from Home staff/)).toBeNull();
    expect(screen.queryByRole("heading", { name: "Next upcoming holiday" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Edit Holiday Details" }));
    expect(edits.map((holiday) => holiday.id)).toEqual(["h-3"]);
  });
});

describe("HolidayInspectorSidebar: a plain working day", () => {
  it("says no holiday, clamps the leave bar, shows zero at work and closes from the footer", () => {
    const { closes } = renderInspector({
      inspect: PLAIN_IMPACT,
      overview: { ...OVERVIEW, holidays: [] },
    });

    expect(screen.getByText("● Plain Working Day")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Edit" })).toBeNull();
    expect(screen.getByText("No holiday on this friday.")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Christmas" })).toBeNull();
    expect(screen.getByText("5 out of 3 employees are on leave")).toBeInTheDocument();
    const leaveBar = screen.getByRole("img", {
      name: "5 of 3 employees on approved leave",
    });
    expect((leaveBar.firstElementChild as HTMLElement).style.width).toBe("100%");
    expect(screen.getByText("0 team members at work as usual")).toBeInTheDocument();
    expect(screen.getByText("All offices open.")).toBeInTheDocument();
    expect(screen.queryByText(/Work from Home staff/)).toBeNull();
    expect(screen.queryByRole("heading", { name: "Next upcoming holiday" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Delete Holiday" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(closes).toHaveLength(1);
  });

  it("shows a single team member at work and a zero-sized bar when nobody is tracked", () => {
    renderInspector({
      inspect: { ...PLAIN_IMPACT, approvedLeaveCount: 1, trackedCount: 2 },
      overview: { ...OVERVIEW, holidays: [] },
    });
    expect(screen.getByText("1 team member at work as usual")).toBeInTheDocument();
    const halfBar = screen.getByRole("img", { name: "1 of 2 employees on approved leave" });
    expect((halfBar.firstElementChild as HTMLElement).style.width).toBe("50%");
    cleanup();

    renderInspector({
      inspect: { ...PLAIN_IMPACT, approvedLeaveCount: 0, trackedCount: 0 },
      overview: { ...OVERVIEW, holidays: [] },
    });
    const emptyBar = screen.getByRole("img", { name: "0 of 0 employees on approved leave" });
    expect((emptyBar.firstElementChild as HTMLElement).style.width).toBe("0%");
    expect(screen.getByText("0 team members at work as usual")).toBeInTheDocument();
  });
});

describe("HolidayInspectorSidebar: the inline delete confirmation", () => {
  it("asks once, cancels back to the buttons, then posts remove and closes on done", async () => {
    let resolveAction: (result: HolidayActionResult) => void = () => undefined;
    const pending = new Promise<HolidayActionResult>((resolve) => {
      resolveAction = resolve;
    });
    const forms: Array<Record<string, string>> = [];
    const { closes, methods } = renderInspector({
      action: async (form) => {
        forms.push(Object.fromEntries([...form.entries()].map(([k, v]) => [String(k), String(v)])));
        return pending;
      },
    });

    fireEvent.click(screen.getByRole("button", { name: "Delete Holiday" }));
    expect(
      screen.getByText(
        "Remove Christmas? The offices it covers get this day back as a working day.",
      ),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByText(/Remove Christmas\?/)).toBeNull();
    expect(screen.getByRole("button", { name: "Delete Holiday" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Delete Holiday" }));
    fireEvent.click(screen.getByRole("button", { name: "Yes, delete" }));

    const deleting = await screen.findByRole("button", { name: "Deleting…" });
    expect(deleting).toBeDisabled();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Close inspector" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Edit" })).toBeDisabled();
    const dialog = screen.getByRole("dialog", { name: "Holiday inspector" });
    const cancelEvent = new Event("cancel", { cancelable: true });
    fireEvent(dialog, cancelEvent);
    expect(cancelEvent.defaultPrevented).toBe(true);
    expect(closes).toHaveLength(0);
    await waitFor(() => expect(forms).toEqual([{ intent: "remove", id: "h-1" }]));
    expect(methods).toEqual(["POST"]);

    resolveAction({ kind: "remove", state: "done" });
    await waitFor(() => expect(closes).toHaveLength(1));
  });

  it("closes exactly once after delete even when the parent re-renders with a new onClose", async () => {
    let resolveAction: (result: HolidayActionResult) => void = () => undefined;
    const pending = new Promise<HolidayActionResult>((resolve) => {
      resolveAction = resolve;
    });
    function Harness() {
      const [closes, setCloses] = useState(0);
      return (
        <>
          <span data-testid="close-count">{closes}</span>
          <HolidayInspectorSidebar
            inspect={HOLIDAY_IMPACT}
            overview={OVERVIEW}
            onClose={() => setCloses((count) => count + 1)}
            onEdit={() => undefined}
          />
        </>
      );
    }
    const router = createMemoryRouter(
      [
        {
          path: "/",
          element: <Harness />,
          action: async ({ request }) => {
            await request.formData();
            return pending;
          },
        },
      ],
      { initialEntries: ["/"] },
    );
    render(<RouterProvider router={router} />);

    fireEvent.click(screen.getByRole("button", { name: "Delete Holiday" }));
    fireEvent.click(screen.getByRole("button", { name: "Yes, delete" }));
    await screen.findByRole("button", { name: "Deleting…" });
    resolveAction({ kind: "remove", state: "done" });
    await waitFor(() => expect(screen.getByTestId("close-count")).toHaveTextContent("1"));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(screen.getByTestId("close-count")).toHaveTextContent("1");
  });

  it("keeps the confirmation open, stops the spinner and shows the refusal alert on error", async () => {
    const { closes } = renderInspector({
      action: () => ({
        kind: "remove",
        state: "error",
        message: "This holiday could not be found. Refresh and try again.",
      }),
    });

    fireEvent.click(screen.getByRole("button", { name: "Delete Holiday" }));
    fireEvent.click(screen.getByRole("button", { name: "Yes, delete" }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("This holiday could not be found. Refresh and try again.");
    expect(screen.queryByRole("button", { name: "Deleting…" })).toBeNull();
    expect(screen.getByRole("button", { name: "Yes, delete" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeEnabled();
    expect(screen.getByText(/Remove Christmas\?/)).toBeInTheDocument();
    expect(closes).toHaveLength(0);

    // Cancelling dismisses the refused attempt; reopening must not replay the old alert.
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("alert")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Delete Holiday" }));
    expect(screen.queryByRole("alert")).toBeNull();
    // A second refused attempt still reports its own error, even with the same copy.
    fireEvent.click(screen.getByRole("button", { name: "Yes, delete" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "This holiday could not be found. Refresh and try again.",
    );
    expect(closes).toHaveLength(0);
  });
});
