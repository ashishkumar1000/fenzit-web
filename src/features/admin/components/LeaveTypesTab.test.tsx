import { afterEach, describe, expect, it } from "bun:test";
import { fireEvent, screen, waitFor } from "@testing-library/react";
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

  it("marks a dirty card and keeps the marker on a non-selected card until saved", async () => {
    renderRouted(
      <LeaveTypesTab
        rows={[
          typeRow({
            id: "t-earned",
            name: "Earned Leave",
            code: "earned",
            carryForward: true,
          }),
          typeRow({
            id: "t-sick",
            name: "Sick Leave",
            code: "sick",
            accrualDays: 0.5,
          }),
        ]}
      />,
    );
    const earned = screen.getByRole("button", { name: /Earned Leave/, pressed: true });
    const sick = screen.getByRole("button", { name: /Sick Leave/, pressed: false });
    expect(earned).toHaveTextContent("Editing Now");
    fireEvent.change(screen.getAllByLabelText("Days given each month")[0], {
      target: { value: "1.5" },
    });
    await waitFor(() => expect(earned).toHaveTextContent("Editing · Unsaved"));
    fireEvent.click(sick);
    expect(screen.getByRole("button", { name: /Earned Leave/, pressed: false })).toHaveTextContent(
      "Click to Edit · Unsaved",
    );
    expect(screen.getByRole("button", { name: /Sick Leave/, pressed: true })).toHaveTextContent(
      "Editing Now",
    );
    // The draft survives the switch; returning and restoring it clears the marker.
    fireEvent.click(screen.getByRole("button", { name: /Earned Leave/, pressed: false }));
    expect(screen.getAllByLabelText("Days given each month")[0]).toHaveValue("1.5");
    fireEvent.change(screen.getAllByLabelText("Days given each month")[0], {
      target: { value: "1" },
    });
    await waitFor(() =>
      expect(screen.getByRole("button", { name: /Earned Leave/, pressed: true })).toHaveTextContent(
        "Editing Now",
      ),
    );
  });

  it("marks an invalid draft unsaved and keeps the marker until the value is valid", async () => {
    renderRouted(
      <LeaveTypesTab
        rows={[
          typeRow({ id: "t-earned", name: "Earned Leave", code: "earned" }),
          typeRow({ id: "t-sick", name: "Sick Leave", code: "sick", accrualDays: 0.5 }),
        ]}
      />,
    );
    const earned = screen.getByRole("button", { name: /Earned Leave/, pressed: true });
    expect(earned).toHaveTextContent("Editing Now");
    const rate = screen.getAllByLabelText("Days given each month")[0];
    fireEvent.change(rate, { target: { value: "999" } });
    await waitFor(() => expect(earned).toHaveTextContent("Editing · Unsaved"));
    expect(screen.getByRole("button", { name: "Save Earned Leave" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: /Sick Leave/, pressed: false }));
    expect(screen.getByRole("button", { name: /Earned Leave/, pressed: false })).toHaveTextContent(
      "Click to Edit · Unsaved",
    );
    fireEvent.click(screen.getByRole("button", { name: /Earned Leave/, pressed: false }));
    fireEvent.change(screen.getAllByLabelText("Days given each month")[0], {
      target: { value: "1" },
    });
    await waitFor(() =>
      expect(screen.getByRole("button", { name: /Earned Leave/, pressed: true })).toHaveTextContent(
        "Editing Now",
      ),
    );
  });
});
