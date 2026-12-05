import { afterEach, describe, expect, it } from "bun:test";
import { ProfileExtrasCard } from "./ProfileExtrasCard";
import { ExtrasPanel } from "../payroll/ExtrasPanel";
import { offCycleRow, panelData, renderRouted, resetFake } from "../../../../testing/extrasKit";

afterEach(() => {
  resetFake();
  document.body.innerHTML = "";
});

const totalsOf = (): (string | null)[] =>
  [...document.querySelectorAll("dl dd")].map((d) => d.textContent);

/** XP-8 AC3: the profile card and the Extra Payments tab never disagree, in any month state. */
const STATES = {
  staged: { monthLocked: false, status: "staged" as const },
  applied: { monthLocked: false, status: "applied" as const },
  locked: { monthLocked: true, status: "applied" as const },
};

describe.each(Object.entries(STATES))("card and tab totals (%s month)", (_name, s) => {
  const lines = [
    offCycleRow({ id: "a", amount: 5000, status: s.status }),
    offCycleRow({ id: "b", label: "Advance", amount: -1200, status: s.status }),
    offCycleRow({ id: "c", label: "Loan", amount: -300.5, status: s.status }),
  ];
  it("shows the same figures on both", () => {
    renderRouted(
      <ProfileExtrasCard
        extras={{
          ok: true,
          data: { month: "2026-11", salaryMonth: "2026-11", monthLocked: s.monthLocked, lines },
        }}
        memberName="Asha V"
        memberUserId="u-1"
        basePath="/admin/people/u-1"
      />,
    );
    const card = totalsOf();
    document.body.innerHTML = "";
    renderRouted(
      <ExtrasPanel
        data={panelData({
          monthLocked: s.monthLocked,
          lines: { ok: true, data: lines },
          allLines: lines,
        })}
      />,
    );
    expect(card).toEqual(["₹5,000.00", "−₹1,500.50", "₹3,499.50"]);
    expect(totalsOf()).toEqual(card);
  });
});
