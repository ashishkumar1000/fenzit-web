import { afterEach, describe, expect, it } from "bun:test";
import { fireEvent, screen } from "@testing-library/react";
import { ProfileExtrasCard } from "./ProfileExtrasCard";
import { ExtrasPanel } from "../payroll/ExtrasPanel";
import { offCycleRow, panelData, renderRouted, resetFake } from "../../../../testing/extrasKit";

afterEach(resetFake);

const data = (over: Record<string, unknown> = {}) => ({
  month: "2026-11",
  salaryMonth: "2026-11",
  monthLocked: false,
  lines: [
    offCycleRow({ id: "a", amount: 5000 }),
    offCycleRow({ id: "b", label: "Advance", amount: -1200 }),
  ],
  ...over,
});

function show(extras: Parameters<typeof ProfileExtrasCard>[0]["extras"]) {
  renderRouted(
    <ProfileExtrasCard
      extras={extras}
      memberName="Asha V"
      memberUserId="u 1/x"
      basePath="/admin/people/u-1"
    />,
  );
}

describe("Profile extras card", () => {
  it("lists the month's lines with the table caption naming the person and month", () => {
    show({ ok: true, data: data() });
    expect(
      screen.getByRole("table", { name: "Extra payments for Asha V in November 2026" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Festival bonus")).toBeInTheDocument();
  });

  it("links to the tab filtered to this employee and month, id URL-encoded", () => {
    show({ ok: true, data: data() });
    expect(screen.getByRole("link", { name: "Manage extra payments" })).toHaveAttribute(
      "href",
      "/admin/company/payroll?tab=extras&month=2026-11&employee=u%201%2Fx",
    );
  });

  it("empty month: a sentence naming the person, no table", () => {
    show({ ok: true, data: data({ lines: [] }) });
    expect(screen.getByText("No extra payments for Asha V in November 2026.")).toBeInTheDocument();
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("failed read: the card says so and keeps its title", () => {
    show({ ok: false });
    expect(screen.getByText("The extra payments could not load.")).toBeInTheDocument();
    expect(screen.getByText("Extra payments")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Manage extra payments" })).toBeNull();
  });

  it("offers cancel only: no Edit, no Fix, no add", () => {
    show({
      ok: true,
      data: data({
        lines: [offCycleRow({}), offCycleRow({ id: "p", status: "applied", label: "Paid" })],
      }),
    });
    expect(
      screen.getByRole("button", { name: "Cancel Festival bonus for Asha V" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Edit / })).toBeNull();
    expect(screen.queryByRole("button", { name: /with a new line/ })).toBeNull();
    expect(screen.queryByRole("button", { name: "Add extra payment" })).toBeNull();
  });

  it("a locked month offers no cancel at all", () => {
    show({ ok: true, data: data({ monthLocked: true }) });
    expect(screen.queryByRole("button", { name: /^Cancel / })).toBeNull();
  });

  it("the cancel button opens the shared cancel dialog", () => {
    show({ ok: true, data: data() });
    fireEvent.click(screen.getByRole("button", { name: "Cancel Festival bonus for Asha V" }));
    expect(screen.getByRole("dialog", { name: "Cancel extra payment" })).toHaveAttribute("open");
  });

  it("month links stay on the profile's payroll tab", () => {
    show({ ok: true, data: data() });
    expect(screen.getByRole("link", { name: /Previous/ })).toHaveAttribute(
      "href",
      "/admin/people/u-1?tab=payroll&month=2026-10",
    );
  });

  it("its totals equal the Extra Payments tab's totals for the same lines", () => {
    const lines = data().lines;
    show({ ok: true, data: data() });
    const cardTotals = [...document.querySelectorAll("dl dd")].map((d) => d.textContent);
    document.body.innerHTML = "";
    renderRouted(
      <ExtrasPanel data={panelData({ lines: { ok: true, data: lines }, allLines: lines })} />,
    );
    const tabTotals = [...document.querySelectorAll("dl dd")].map((d) => d.textContent);
    expect(cardTotals.length).toBeGreaterThan(0);
    expect(cardTotals).toEqual(tabTotals);
    expect(cardTotals).toEqual(["₹5,000.00", "−₹1,200.00", "₹3,800.00"]);
  });
});
