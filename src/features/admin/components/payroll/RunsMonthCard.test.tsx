import { describe, expect, it } from "bun:test";
import { render, screen } from "@testing-library/react";
import type { PayrollRunView } from "../../payrollRunApi";
import { RunCard } from "./RunsMonthCard";

// The run card's status pill stays words only. The failed calculation's scene
// lives in the failure card above it, so the pill must not grow a drawing or
// an icon of its own — and it still names the state plainly.

function runRow(overrides: Partial<PayrollRunView> = {}): PayrollRunView {
  return {
    id: "run-1",
    month: "2026-11",
    status: "completed",
    summary: null,
    errorMessage: null,
    startedAt: "2026-11-25T03:10:00.000Z",
    finishedAt: "2026-11-25T03:12:00.000Z",
    ...overrides,
  };
}

describe("Run card: the status pill", () => {
  it("names a failed run in words alone, with no drawing inside the pill", () => {
    const { container } = render(
      <RunCard run={runRow({ status: "failed", errorMessage: "worker exited" })} />,
    );

    const pill = screen.getByText("Failed");
    expect(pill.tagName).toBe("SPAN");
    expect(pill.textContent).toBe("Failed");
    expect(pill.querySelector("svg")).toBeNull();
    // The scene belongs to the failure card, never to this one.
    expect(container.querySelector('svg[viewBox="0 0 340 300"]')).toBeNull();
  });

  it("keeps the other states in words too", () => {
    const { unmount } = render(<RunCard run={runRow({ status: "queued" })} />);
    expect(screen.getByText("Waiting to Start")).toBeInTheDocument();
    unmount();

    render(<RunCard run={runRow({ status: "completed" })} />);
    expect(screen.getByText("Completed")).toBeInTheDocument();
  });
});

describe("Run card: the times", () => {
  it("shows a dash for a finished time the wire has not answered yet", () => {
    render(<RunCard run={runRow({ status: "running", finishedAt: null })} />);

    expect(screen.getByText("Finished At").nextElementSibling).toHaveTextContent("—");
  });
});
