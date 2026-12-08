import { describe, expect, it } from "bun:test";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { sentRequests } from "../testing/fetchMock";
import { payroll, renderPayrollAt, runRow, setUpPayrollPageTests } from "../testing/payrollPageKit";

setUpPayrollPageTests();

// The salary-month read is the runs tab's first fetch: without it the loader
// refuses to guess a month and the whole page settles on the failed state.
const MONTH_READ = "/payroll/months/current";

function monthReads(): number {
  return sentRequests().filter((request) => request.url.includes(MONTH_READ)).length;
}

function failMonthRead(): void {
  payroll.refusals = {
    [`GET ${MONTH_READ}`]: {
      status: 500,
      body: { error_code: "INTERNAL_ERROR", message: "boom" },
    },
  };
}

describe("Payroll: the page-level failed load", () => {
  it("draws the sketch, keeps it decorative, and keeps the pinned sentence", async () => {
    failMonthRead();
    renderPayrollAt("/admin/company/payroll?tab=runs");

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe("This page could not load.");
    // The loaded view's heading is gone with the page, so the card carries it.
    expect(screen.getByRole("heading", { level: 1, name: "Salary" })).toBeInTheDocument();
    const art = document.querySelector('svg[focusable="false"]');
    expect(art).toBeTruthy();
    expect(art?.getAttribute("aria-hidden")).toBe("true");
    expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy();
  });

  it("retries in place: Try again revalidates the route, restores the page and moves focus", async () => {
    failMonthRead();
    payroll.runs.history = [runRow({ month: "2026-11" })];
    renderPayrollAt("/admin/company/payroll?tab=runs");
    await screen.findByRole("alert");
    const readsBefore = monthReads();

    // The network is healthy again: the retry alone must bring the tab back.
    payroll.refusals = {};
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));

    expect(await screen.findByText("Salary Calculation Summary")).toBeTruthy();
    await waitFor(() => expect(monthReads()).toBeGreaterThan(readsBefore));
    expect(screen.queryByRole("alert")).toBeNull();
    // The retry button unmounted; focus lands on the page heading, not <body>.
    expect(document.activeElement?.tagName).toBe("H1");
    expect(document.activeElement?.textContent).toContain("Salary");
  });
});
