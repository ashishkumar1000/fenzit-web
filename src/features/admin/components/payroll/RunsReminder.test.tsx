import { describe, expect, it } from "bun:test";
import { render, screen } from "@testing-library/react";
import { RunsReminder } from "./RunsReminder";
import type { PayrollMonthStatusView } from "../../payrollViews";

// The salary month's reminder (28-5 D4): the backend chooses the phase, the
// reader's ownership chooses the wording, and the owner's own name is never
// printed back to them as the person who must lock. Nothing shows before the
// salary month ends, or for a month opened read-only from History.

function monthStatus(overrides: Partial<PayrollMonthStatusView> = {}): PayrollMonthStatusView {
  return {
    month: "2026-11",
    runnableMonth: "2026-11",
    canRun: true,
    runBlockedReason: null,
    reminderPhase: "due",
    pendingLeaveRequests: 0,
    missingCheckouts: 0,
    divisorConvention: "fixed-26",
    lastRunDivisor: null,
    locked: false,
    canLock: true,
    lockBlockedReason: null,
    ownerName: "Ravi Kumar",
    ...overrides,
  };
}

function renderReminder(
  overrides: Partial<PayrollMonthStatusView> = {},
  props: { isOwner?: boolean; viewingOther?: boolean } = {},
) {
  const status = monthStatus(overrides);
  return render(
    <RunsReminder
      status={status}
      ownerName={status.ownerName}
      isOwner={props.isOwner ?? false}
      month={status.month}
      viewingOther={props.viewingOther ?? false}
    />,
  );
}

describe("RunsReminder: the due phase", () => {
  it("tells everyone to run the salary month, owner or not", () => {
    const owner = renderReminder({ reminderPhase: "due" }, { isOwner: true });
    expect(
      screen.getByText("Calculate salary for November 2026 — pay employees by 7 December 2026"),
    ).toBeInTheDocument();
    expect(screen.getByRole("status")).toBeInTheDocument();
    owner.unmount();

    renderReminder({ reminderPhase: "due" }, { isOwner: false });
    expect(
      screen.getByText("Calculate salary for November 2026 — pay employees by 7 December 2026"),
    ).toBeInTheDocument();
  });

  it("rolls the pay-by month over a year boundary", () => {
    renderReminder({ month: "2026-12", reminderPhase: "due" }, { isOwner: true });
    expect(
      screen.getByText("Calculate salary for December 2026 — pay employees by 7 January 2027"),
    ).toBeInTheDocument();
  });
});

describe("RunsReminder: the awaiting-lock phase", () => {
  it("asks the owner to review and lock, never naming them as someone else", () => {
    renderReminder({ reminderPhase: "awaitingLock" }, { isOwner: true });
    expect(
      screen.getByText("Review and lock November 2026 — pay employees by 7 December 2026"),
    ).toBeInTheDocument();
    // The owner's own name is the owner's to lock — the banner never says
    // "Ravi Kumar needs to..." to Ravi Kumar.
    expect(screen.queryByText(/Ravi Kumar needs to review/)).toBeNull();
  });

  it("names the owner to a second admin", () => {
    renderReminder({ reminderPhase: "awaitingLock" }, { isOwner: false });
    expect(
      screen.getByText("Ravi Kumar needs to review and lock November 2026"),
    ).toBeInTheDocument();
  });

  it("falls back to a neutral line when the company has no owner name", () => {
    renderReminder({ reminderPhase: "awaitingLock", ownerName: null }, { isOwner: false });
    expect(
      screen.getByText("The company owner needs to review and lock November 2026"),
    ).toBeInTheDocument();
  });

  it("treats a blank owner name as no name", () => {
    renderReminder({ reminderPhase: "awaitingLock", ownerName: "   " }, { isOwner: false });
    expect(
      screen.getByText("The company owner needs to review and lock November 2026"),
    ).toBeInTheDocument();
  });
});

describe("RunsReminder: the overdue phase", () => {
  it.each([true, false])("shows a red alert with words, not colour alone (owner=%s)", (isOwner) => {
    renderReminder({ reminderPhase: "overdue" }, { isOwner });
    expect(
      screen.getByText(
        "Wages for November 2026 are overdue. Pay employees by the 7th of the next month.",
      ),
    ).toBeInTheDocument();
    const alert = screen.getByRole("alert");
    expect(alert).toBeInTheDocument();
    // The icon is the second signal beside the colour (WCAG 1.4.1).
    expect(alert.querySelector("svg")).not.toBeNull();
  });
});

describe("RunsReminder: when nothing shows", () => {
  it("renders nothing before the salary month has ended", () => {
    const { container } = renderReminder({ reminderPhase: null });
    expect(container).toBeEmptyDOMElement();
  });

  it("renders nothing for a month opened read-only from History", () => {
    const { container } = renderReminder({ reminderPhase: "due" }, { viewingOther: true });
    expect(container).toBeEmptyDOMElement();
  });

  it("renders nothing for a phase the console does not know", () => {
    // The wire type is a closed union, but a newer backend must never print
    // "undefined salary is overdue".
    const { container } = renderReminder({
      reminderPhase: "paused" as unknown as PayrollMonthStatusView["reminderPhase"],
    });
    expect(container).toBeEmptyDOMElement();
  });
});
