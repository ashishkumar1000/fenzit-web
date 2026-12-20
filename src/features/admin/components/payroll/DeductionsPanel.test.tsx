import { afterEach, describe, expect, it } from "bun:test";
import { fireEvent, screen, within } from "@testing-library/react";
import { DeductionsPanel } from "./DeductionsPanel";
import type { DeductionHeadView } from "../../payrollViews";
import { fake, renderRouted, resetFake } from "../../../../testing/extrasKit";
import type { ExtrasActionResult } from "../../extrasAction";

function actionResult(result: Record<string, unknown>): void {
  fake.result = result as unknown as ExtrasActionResult;
}

afterEach(resetFake);

const EMPTY_TITLE = "No deductions yet.";
const EMPTY_GUIDANCE = "Add your first deduction and it will apply from the month you choose.";

function head(overrides: Partial<DeductionHeadView> = {}): DeductionHeadView {
  return {
    id: "h-1",
    name: "Professional Tax",
    kind: "flat",
    amount: "200.00",
    basis: null,
    effectiveFrom: "2026-04-01",
    active: true,
    updatedAt: "2026-04-01T00:00:00Z",
    ...overrides,
  };
}

describe("Deductions panel: first run", () => {
  it("draws the setup state, not an empty table, when there are no heads", () => {
    renderRouted(<DeductionsPanel heads={{ ok: true, data: [] }} />);
    expect(screen.getByText(EMPTY_TITLE)).toBeInTheDocument();
    expect(screen.getByText(EMPTY_GUIDANCE)).toBeInTheDocument();
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("keeps the add control reachable from the empty state", () => {
    renderRouted(<DeductionsPanel heads={{ ok: true, data: [] }} />);
    expect(screen.getByRole("button", { name: "Add deduction" })).toBeInTheDocument();
  });

  it("shows the table, and no setup block, once a head exists", () => {
    renderRouted(<DeductionsPanel heads={{ ok: true, data: [head()] }} />);
    const table = screen.getByRole("table");
    expect(within(table).getByText("Professional Tax")).toBeInTheDocument();
    expect(screen.queryByText(EMPTY_TITLE)).toBeNull();
    expect(screen.queryByText(EMPTY_GUIDANCE)).toBeNull();
  });

  it("shows the first salary month a mid-month head actually governs", () => {
    renderRouted(
      <DeductionsPanel heads={{ ok: true, data: [head({ effectiveFrom: "2026-04-20" })] }} />,
    );
    expect(screen.getByText("1 May 2026")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Stop Professional Tax from 1 May 2026" }),
    ).toBeInTheDocument();
  });

  it("lists a stopped head too — the tab is history, not a filter", () => {
    renderRouted(<DeductionsPanel heads={{ ok: true, data: [head({ active: false })] }} />);
    expect(screen.getByText("Professional Tax")).toBeInTheDocument();
    expect(screen.queryByText(EMPTY_TITLE)).toBeNull();
  });

  it("a failed read reports the failure, not the setup state", () => {
    renderRouted(<DeductionsPanel heads={{ ok: false }} />);
    expect(screen.getByText("We could not load the deduction details.")).toBeInTheDocument();
    expect(screen.queryByText(EMPTY_TITLE)).toBeNull();
  });
});

describe("Deductions panel: refused row actions", () => {
  it("shows a refused resume inline on the stopped row", async () => {
    actionResult({ kind: "head-resume", state: "error", message: "Resume refused." });
    renderRouted(<DeductionsPanel heads={{ ok: true, data: [head({ active: false })] }} />);
    fireEvent.click(
      screen.getByRole("button", { name: "Resume Professional Tax from 1 Apr 2026" }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent("Resume refused.");
  });

  it("shows a refused stop inside the stop dialog", async () => {
    actionResult({ kind: "head-deactivate", state: "error", message: "Stop refused." });
    renderRouted(<DeductionsPanel heads={{ ok: true, data: [head()] }} />);
    fireEvent.click(screen.getByRole("button", { name: "Stop Professional Tax from 1 Apr 2026" }));
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "Stop deduction" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Stop refused.");
  });

  it("shows a refused delete inside the delete dialog", async () => {
    actionResult({ kind: "head-delete", state: "error", message: "Delete refused." });
    renderRouted(<DeductionsPanel heads={{ ok: true, data: [head()] }} />);
    fireEvent.click(
      screen.getByRole("button", { name: "Delete Professional Tax from 1 Apr 2026" }),
    );
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "Delete deduction" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Delete refused.");
  });
});
