import { afterEach, describe, expect, it } from "bun:test";
import { screen } from "@testing-library/react";
import { RunsHistoryCard } from "./RunsHistoryCard";
import { runRow } from "../../../../testing/payrollPageKit";
import { renderRouted, resetFake } from "../../../../testing/extrasKit";

afterEach(resetFake);

const EMPTY_TITLE = "No salary calculations have been done yet.";
const EMPTY_GUIDANCE = "Once you calculate salary for a month, the details will appear here.";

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

  it("keeps the card's own heading and lede above it", () => {
    renderRouted(card([]));
    expect(screen.getByRole("heading", { name: "Salary History" })).toBeInTheDocument();
    expect(
      screen.getByText("See the salary calculations that have been done earlier."),
    ).toBeInTheDocument();
  });

  it("shows the table, and no setup block, once a run exists", () => {
    renderRouted(card([runRow({ month: "2026-11" })]));
    expect(screen.getByRole("table")).toBeInTheDocument();
    expect(screen.queryByText(EMPTY_TITLE)).toBeNull();
    expect(screen.queryByText(EMPTY_GUIDANCE)).toBeNull();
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
