import { afterEach, describe, expect, it } from "bun:test";
import { fireEvent, screen } from "@testing-library/react";
import { RunsHistoryCard } from "./RunsHistoryCard";
import { runRow } from "../../../../testing/payrollPageKit";
import { renderRouted, resetFake } from "../../../../testing/extrasKit";

afterEach(resetFake);

const EMPTY_TITLE = "No salary has been calculated yet.";
const EMPTY_GUIDANCE = "Once you calculate salary for a month, it will appear here.";

function card(history: Parameters<typeof RunsHistoryCard>[0]["history"]) {
  return <RunsHistoryCard history={history} chosenMonth="2026-11" salaryMonth="2026-11" />;
}

describe("Salary history card: first run", () => {
  it("draws the setup state when no calculation has ever run", () => {
    renderRouted(card([]));
    expect(screen.getByText(EMPTY_TITLE)).toBeInTheDocument();
    expect(screen.getByText(EMPTY_GUIDANCE)).toBeInTheDocument();
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("keeps the card's own heading, with no lede to repeat it", () => {
    renderRouted(card([]));
    expect(screen.getByRole("heading", { name: "History" })).toBeInTheDocument();
    expect(
      screen.queryByText("See the salary calculations that have been done earlier."),
    ).toBeNull();
  });

  it("shows the table, and no setup block, once a run exists", () => {
    renderRouted(card([runRow({ month: "2026-11" })]));
    expect(screen.getByRole("table", { name: "Payroll runs table" })).toBeInTheDocument();
    expect(screen.queryByText(EMPTY_TITLE)).toBeNull();
    expect(screen.queryByText(EMPTY_GUIDANCE)).toBeNull();
  });

  it("numbers the month's earlier runs and calls the oldest one the first", () => {
    renderRouted(
      card([
        runRow({ month: "2026-11", id: "run-3" }),
        runRow({ month: "2026-11", id: "run-2" }),
        runRow({ month: "2026-11", id: "run-1" }),
      ]),
    );
    fireEvent.click(screen.getByRole("button", { name: /Show 2 earlier runs for/ }));
    expect(screen.getByText("Run #2")).toBeInTheDocument();
    expect(screen.getByText("Earlier calculation")).toBeInTheDocument();
    expect(screen.getByText("Run #1")).toBeInTheDocument();
    expect(screen.getByText("Initial calculation")).toBeInTheDocument();
  });

  it("shows the newest run of a month and keeps the earlier one behind a toggle", () => {
    renderRouted(
      card([
        runRow({ month: "2026-11", id: "run-new" }),
        runRow({ month: "2026-11", id: "run-old" }),
      ]),
    );
    expect(screen.getByRole("button", { name: /Show 1 earlier run for/ })).toBeInTheDocument();
  });
});
