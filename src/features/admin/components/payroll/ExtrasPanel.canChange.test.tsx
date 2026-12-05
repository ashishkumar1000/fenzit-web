import { afterEach, describe, expect, it } from "bun:test";
import { screen } from "@testing-library/react";
import { ExtrasPanel } from "./ExtrasPanel";
import {
  member,
  offCycleRow,
  panelData,
  renderRouted,
  resetFake,
} from "../../../../testing/extrasKit";
import type { MemberRow } from "../../companyApi";

afterEach(resetFake);

// 28-20: Edit needs an active, tracked person the caller may pay-edit. Cancel
// needs only pay authority, so a deactivated or removed person's staged line
// can still be cancelled. Every row stays readable.

const with_ = (id: string, name: string, over: Partial<MemberRow>): MemberRow =>
  ({ ...member(id, name), ...over }) as MemberRow;

function show(people: MemberRow[]) {
  const lines = people.map((p, i) =>
    offCycleRow({
      id: `l${i}`,
      membershipId: p.membershipId,
      employeeName: p.name,
      label: `Bonus ${i}`,
    }),
  );
  renderRouted(
    <ExtrasPanel
      data={panelData({
        members: { ok: true, data: people },
        lines: { ok: true, data: lines },
        allLines: lines,
      })}
    />,
  );
}

describe("Extras tab: who can be changed", () => {
  it("an active, editable employee has Edit and Cancel", () => {
    show([with_("u-1", "Asha V", { canEditPay: true })]);
    expect(screen.getByRole("button", { name: /^Edit Bonus 0/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Cancel Bonus 0/ })).toBeInTheDocument();
  });

  it("a missing canEditPay (older BE) still allows it", () => {
    show([member("u-1", "Asha V")]);
    expect(screen.getByRole("button", { name: /^Edit Bonus 0/ })).toBeInTheDocument();
  });

  it.each([["canEditPay false", { canEditPay: false }]])(
    "%s: no Edit or Cancel, row still readable",
    (_why, over) => {
      show([with_("u-1", "Asha V", over)]);
      expect(screen.queryByRole("button", { name: /^(Edit|Cancel) / })).toBeNull();
      expect(screen.getByText("Bonus 0")).toBeInTheDocument();
      expect(screen.getByText("Asha V")).toBeInTheDocument();
    },
  );

  // The old test expected no Cancel here; that was wrong about the requirement
  // (a staged line of a leaver must be cancellable before the run pays it).
  it.each([
    ["the owner", { isOwner: true }],
    ["a deactivated person", { status: "deactivated" as const }],
    ["a removed person", { status: "removed" as const }],
  ])("%s: Cancel stays, Edit is gone", (_why, over) => {
    show([with_("u-1", "Asha V", over)]);
    expect(screen.queryByRole("button", { name: /^Edit / })).toBeNull();
    expect(screen.getByRole("button", { name: /^Cancel Bonus 0/ })).toBeInTheDocument();
  });

  it("Cancel does not depend on the roster status flags", () => {
    show([with_("u-1", "Asha V", { isOwner: false, canEditPay: true })]);
    expect(screen.getByRole("button", { name: /^Cancel Bonus 0/ })).toBeInTheDocument();
  });

  it("members read failed: Cancel is offered (the BE refuses), Edit is not", () => {
    const lines = [
      offCycleRow({ id: "l0", membershipId: "m-x", employeeName: "Asha V", label: "Bonus 0" }),
    ];
    renderRouted(
      <ExtrasPanel
        data={panelData({
          members: { ok: false },
          lines: { ok: true, data: lines },
          allLines: lines,
        })}
      />,
    );
    expect(screen.getByRole("button", { name: /^Cancel Bonus 0/ })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Edit / })).toBeNull();
  });

  it("only the refused person's row loses the buttons", () => {
    show([with_("u-1", "Asha V", { canEditPay: false }), with_("u-2", "Bunty R", {})]);
    expect(screen.queryByRole("button", { name: /^Edit Bonus 0/ })).toBeNull();
    expect(screen.getByRole("button", { name: /^Edit Bonus 1/ })).toBeInTheDocument();
  });
});
