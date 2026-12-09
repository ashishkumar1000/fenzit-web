import { describe, expect, it } from "bun:test";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { jsonResponse, setRespond, sentRequests } from "../testing/fetchMock";
import {
  BASIC_ID,
  payroll,
  renderPayrollAt,
  setUpPayrollPageTests,
  structureRow,
} from "../testing/payrollPageKit";

setUpPayrollPageTests();

describe("Payroll: the tabs fetch only their own section", () => {
  it("opens on Components and asks for the component library", async () => {
    renderPayrollAt("/admin/company/payroll");
    await screen.findByText("Basic salary");
    const reads = sentRequests().filter((r) => r.url.includes("/payroll/components"));
    expect(reads.length).toBe(1);
    // No other payroll section's endpoint fires for the bare address.
    expect(sentRequests().some((r) => r.url.includes("/payroll/deduction-heads"))).toBe(false);
    expect(sentRequests().some((r) => r.url.includes("/payroll/pf-config"))).toBe(false);
  });

  it("reads the revision list for the employee the address names", async () => {
    payroll.structures["u-a"] = [
      structureRow("2026-09-01", [
        {
          componentId: BASIC_ID,
          componentName: "Basic salary",
          amount: "20000.00",
          computedAmount: "20000.00",
        },
      ]),
    ];
    renderPayrollAt("/admin/company/payroll?tab=structures&employee=u-a");
    await screen.findByRole("button", { name: /Revision/ });
    expect(sentRequests().some((r) => r.url.includes("/members/u-a/salary-structures"))).toBe(true);
    // The picker needs the team and the line builder needs the library.
    expect(sentRequests().some((r) => r.url.endsWith("/members"))).toBe(true);
    expect(sentRequests().some((r) => r.url.includes("/payroll/components"))).toBe(true);
  });

  it("treats a stale employee id as nobody chosen, not as a failed page", async () => {
    // The kit 404s a member id that is not on the team — this exercises the
    // loader's BE-404 mapping, not just an empty fake answer.
    renderPayrollAt("/admin/company/payroll?tab=structures&employee=u-gone");
    await screen.findByText(/Please select an employee to see their salary details/);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("renders each section's retry line when its read fails", async () => {
    payroll.refusals = {
      "GET /payroll/components": {
        status: 500,
        body: { error_code: "INTERNAL_ERROR", message: "boom" },
      },
    };
    renderPayrollAt("/admin/company/payroll?tab=components");
    await screen.findByText(/could not load/);
    expect(screen.getByRole("alert")).toBeTruthy();
  });

  it("reads both deduction sections for the merged tab and switches the card", async () => {
    renderPayrollAt("/admin/company/payroll?tab=deductions");
    await screen.findByText("Statutory Deductions");
    expect(screen.getByText("Non-Statutory Deductions")).toBeInTheDocument();
    await screen.findByText("PF Deduction");
    await screen.findByText("ESI Deduction");
    expect(
      screen.getByRole("button", { name: /^Statutory Deductions/ }).getAttribute("aria-pressed"),
    ).toBe("true");
    // Nothing is switched on in the fixture, so no section claims to be
    // showing anything below.
    expect(screen.getByRole("button", { name: /^Statutory Deductions/ })).not.toHaveTextContent(
      "Showing below",
    );
    // The own heads are read even while their card is not the selected one.
    expect(sentRequests().some((r) => r.url.includes("/payroll/deduction-heads"))).toBe(true);
    // The tax slab card is gone, so its read is gone with it.
    expect(sentRequests().some((r) => r.url.includes("/payroll/tds-config"))).toBe(false);
    expect(sentRequests().some((r) => r.url.includes("/payroll/pf-config"))).toBe(true);
    expect(sentRequests().some((r) => r.url.includes("/payroll/pf-exclusions"))).toBe(true);
    expect(sentRequests().some((r) => r.url.includes("/payroll/esi-config"))).toBe(true);
    expect(sentRequests().some((r) => r.url.includes("/payroll/esi-exclusions"))).toBe(true);

    fireEvent.click(screen.getByRole("button", { name: /^Non-Statutory Deductions/ }));
    expect(await screen.findByText("No deductions have been added yet.")).toBeInTheDocument();
    expect(screen.queryByText("PF Deduction")).toBeNull();
    expect(
      screen
        .getByRole("button", { name: /^Non-Statutory Deductions/ })
        .getAttribute("aria-pressed"),
    ).toBe("true");
  });

  it("reads a section as on when anything inside it deducts", async () => {
    payroll.pfRows = [
      {
        effectiveFrom: "2026-09-01",
        covered: true,
        updatedAt: "2026-09-01T00:00:00Z",
      },
    ];
    payroll.heads = [
      {
        id: "h-pt",
        name: "Professional tax",
        kind: "flat",
        amount: "200.00",
        basis: null,
        effectiveFrom: "2026-04-01",
        active: true,
        updatedAt: "2026-01-01T00:00:00Z",
      },
    ];
    renderPayrollAt("/admin/company/payroll?tab=deductions");
    await screen.findByText("Statutory Deductions");
    expect(screen.getByRole("button", { name: /^Statutory Deductions/ })).toHaveTextContent(
      "Showing below",
    );

    fireEvent.click(screen.getByRole("button", { name: /^Non-Statutory Deductions/ }));
    expect(
      await screen.findByRole("button", { name: /^Non-Statutory Deductions/ }),
    ).toHaveTextContent("Showing below");
  });

  it("keeps an old Government Rules link on the merged Deductions tab", async () => {
    // The tab was merged away; an old link names it and must still land on
    // the deductions screen with its own tab selected.
    renderPayrollAt("/admin/company/payroll?tab=statutory");
    await screen.findByText("Statutory Deductions");
    expect(screen.getByRole("link", { name: "Deductions" }).getAttribute("aria-current")).toBe(
      "page",
    );
    expect(screen.queryByRole("link", { name: "Government Rules" })).toBeNull();
  });

  it("falls back to Components for the removed Salary Calendar tab", async () => {
    // 28-5 deleted the tab; an old link must not render an empty page.
    renderPayrollAt("/admin/company/payroll?tab=calendar&month=2026-10");
    await screen.findByText("Basic salary");
    expect(sentRequests().some((r) => r.url.includes("/payroll/calendar"))).toBe(false);
  });

  it("falls back to Components for an unknown tab", async () => {
    renderPayrollAt("/admin/company/payroll?tab=nonsense");
    await screen.findByText("Basic salary");
  });
});

const MEMBER_ME = {
  id: "u-emp",
  role: "employee",
  name: "Asha",
  platformAdmin: false,
  email: null,
  countryCode: "+91",
  phoneNumber: "9900000002",
  employeeCode: "E-1",
  status: "active",
};

function memberOnly(url: string): Response {
  const pathname = new URL(url, "http://localhost").pathname;
  if (pathname.endsWith("/users/me")) return jsonResponse(MEMBER_ME);
  return jsonResponse([]);
}

describe("Payroll: who may open it", () => {
  it("sends a member home instead of rendering the page", async () => {
    setRespond(memberOnly);
    // The redirect is the observable: the gate bounces to /admin, whose index
    // forwards a member to Me — the FINAL address must be /admin/me (a bare
    // "no fetch fired" waitFor would pass on its first tick, gate or no gate).
    const router = renderPayrollAt("/admin/company/payroll");
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/admin/me");
    });
    expect(sentRequests().some((r) => r.url.includes("/payroll/"))).toBe(false);
  });

  it("keeps the employment resource route behind the owner gate", async () => {
    setRespond(memberOnly);
    const router = renderPayrollAt("/admin/company/employees/employment?userId=u-a");
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/admin/me");
    });
    expect(sentRequests().some((r) => r.url.includes("/members/u-a/employment"))).toBe(false);
  });
});
