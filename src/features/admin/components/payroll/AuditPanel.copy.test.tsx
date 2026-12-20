import { describe, expect, it } from "bun:test";
import { render, screen } from "@testing-library/react";
import { AuditPanel } from "./AuditPanel";
import type { AuditEntryView } from "../../payrollRunApi";
import type { MemberRow } from "../../companyApi";
import { member } from "../../../../testing/extrasKit";

// The audit trail's plain-English detail lines for the remaining action
// shapes: a PF override and an unknown field, a renamed extra payment, a
// repeating series missing its span, PF/ESI exclusion toggles and an ESI
// config without a readable employee rate.

const members: { ok: true; data: MemberRow[] } = {
  ok: true,
  data: [member("u-1", "Asha V")],
};

function entry(id: string, action: string, details: Record<string, unknown>): AuditEntryView {
  return {
    id,
    createdAt: "2026-11-20T10:00:00Z",
    actorId: "u-1",
    action: `payroll.${action}`,
    targetUserId: null,
    details,
  };
}

describe("AuditPanel: remaining detail sentences", () => {
  it("renders every remaining detail shape as a plain-English sentence", () => {
    render(
      <AuditPanel
        members={members}
        entries={{
          ok: true,
          data: [
            entry("e-1", "run_override_set", {
              field: "pf_employee",
              amount: "200",
              month: "2026-11",
            }),
            entry("e-2", "run_override_set", {
              field: "other",
              amount: "50.00",
              month: "2026-11",
            }),
            entry("e-3", "offcycle_updated", {
              old: { label: "Old name" },
              new: { label: "New name" },
            }),
            entry("e-4", "offcycle_updated", {
              old: { label: "Same" },
              new: { label: "Same" },
            }),
            entry("e-5", "offcycle_repeat_staged", { label: "Series start" }),
            entry("e-6", "offcycle_repeat_cancelled", { label: "Series stop" }),
            entry("e-7", "pf_exclusion_set", { excluded: true }),
            entry("e-8", "pf_exclusion_set", { excluded: false }),
            entry("e-9", "esi_config_saved", {
              effective_from: "2026-11-01",
              employeeRate: 75,
              covered: false,
            }),
            entry("e-10", "esi_exclusion_set", { excluded: true }),
            entry("e-11", "esi_exclusion_set", { excluded: false }),
            entry("e-12", "run_override_cleared", {
              field: "pf_employee",
              month: "2026-11",
            }),
          ],
        }}
      />,
    );

    for (const sentence of [
      "Asha V made a change: Employee's PF amount changed to ₹200.00 for November 2026",
      "Asha V made a change: Government deduction amount changed to ₹50.00 for November 2026",
      "Asha V made a change: Old name: Old name. New name: New name.",
      "Asha V made a change: Same",
      "Asha V made a change: Series start",
      "Asha V made a change: Series stop",
      "Asha V made a change: Employee is not covered by PF.",
      "Asha V made a change: Employee is covered by PF.",
      "Asha V made a change: From 1 Nov 2026 – ESI will not apply to employees.",
      "Asha V made a change: Employee is not covered by ESI.",
      "Asha V made a change: Employee is covered by ESI.",
      "Asha V made a change: Employee's PF amount reset to the calculated amount for November 2026",
    ]) {
      expect(screen.getAllByText(sentence).length).toBeGreaterThan(0);
    }
  });
});
