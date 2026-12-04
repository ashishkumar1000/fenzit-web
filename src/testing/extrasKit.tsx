import type { ReactElement } from "react";
import { render } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import type { ExtrasActionResult } from "../features/admin/extrasAction";
import type { MemberRow } from "../features/admin/companyApi";
import { offCycleRow } from "./payrollPageKit";
import { row } from "./employeesPageKit";

/**
 * A small data router for the extra-payment components: the payroll route's
 * action only records what the form posted and answers a canned result, so a
 * test sees the wire (the posted fields) and the on-screen answer without
 * mounting the whole page. Set `gate` to hold the answer and watch the busy state.
 */
export { offCycleRow };

export const fake: {
  posted: Record<string, string>[];
  result: ExtrasActionResult | null;
  gate: Promise<void> | null;
} = { posted: [], result: null, gate: null };

export function resetFake(): void {
  fake.posted = [];
  fake.result = null;
  fake.gate = null;
}

export function member(userId: string, name: string, membershipId = `m-${userId}`): MemberRow {
  return { ...row(userId, name, "employee", "active"), membershipId } as MemberRow;
}

export function renderRouted(ui: ReactElement): void {
  const router = createMemoryRouter(
    [
      {
        path: "/admin/company/payroll",
        element: ui,
        action: async ({ request }) => {
          const form = await request.formData();
          fake.posted.push(Object.fromEntries([...form.entries()].map(([k, v]) => [k, String(v)])));
          if (fake.gate !== null) await fake.gate;
          return fake.result;
        },
      },
    ],
    { initialEntries: ["/admin/company/payroll"] },
  );
  render(<RouterProvider router={router} />);
}

import type { ExtrasTabData } from "../features/admin/extrasLoaders";

export function panelData(overrides: Partial<ExtrasTabData> = {}): ExtrasTabData {
  const people = [member("u-1", "Asha V", "m-1"), member("u-2", "Bunty R", "m-2")];
  return {
    state: "ok",
    tab: "extras",
    month: "2026-11",
    salaryMonth: "2026-11",
    monthLocked: false,
    lines: { ok: true, data: [] },
    allLines: [],
    members: { ok: true, data: people },
    filter: null,
    employeeNotFound: false,
    ...overrides,
  };
}
