import { afterEach, describe, expect, it } from "bun:test";
import { screen } from "@testing-library/react";
import { LeaveTypesTab } from "./LeaveTypesTab";
import type { LeaveTypeRow } from "../leaveApi";
import { renderRouted, resetFake } from "../../../testing/extrasKit";

afterEach(resetFake);

const EMPTY_TITLE = "No leave types yet.";
const EMPTY_GUIDANCE = "The four fixed types appear once the company enables attendance.";

function typeRow(overrides: Partial<LeaveTypeRow> & Pick<LeaveTypeRow, "id" | "name" | "code">) {
  return {
    accrualMode: "monthly",
    accrualDays: 1,
    carryForward: false,
    allowOverBalance: false,
    paid: true,
    enabled: true,
    configurable: true,
    ...overrides,
  } satisfies LeaveTypeRow;
}

describe("Leave types tab: first run", () => {
  it("draws the setup state when the catalog has nothing at all", () => {
    renderRouted(<LeaveTypesTab rows={[]} />);
    expect(screen.getByText(EMPTY_TITLE)).toBeInTheDocument();
    expect(screen.getByText(EMPTY_GUIDANCE)).toBeInTheDocument();
  });

  it("keeps the section's own heading above it", () => {
    renderRouted(<LeaveTypesTab rows={[]} />);
    expect(screen.getByRole("heading", { name: "Leave types" })).toBeInTheDocument();
  });

  it("shows the type cards, and no setup block, once a type exists", () => {
    renderRouted(
      <LeaveTypesTab rows={[typeRow({ id: "t-1", name: "Earned leave", code: "earned" })]} />,
    );
    expect(screen.getByText("Earned leave")).toBeInTheDocument();
    expect(screen.queryByText(EMPTY_TITLE)).toBeNull();
    expect(screen.queryByText(EMPTY_GUIDANCE)).toBeNull();
  });

  it("a catalog of only legacy remnants is not a first run", () => {
    renderRouted(
      <LeaveTypesTab
        rows={[
          typeRow({
            id: "t-legacy",
            name: "Old leave",
            code: null,
            configurable: false,
            enabled: false,
          }),
        ]}
      />,
    );
    expect(screen.getByText(/Kept for history, not editable: Old leave\./)).toBeInTheDocument();
    expect(screen.queryByText(EMPTY_TITLE)).toBeNull();
  });
});
