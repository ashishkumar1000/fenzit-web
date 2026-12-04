import { afterEach, describe, expect, it } from "bun:test";
import { screen } from "@testing-library/react";
import { DivisorCard } from "./DivisorCard";
import { renderRouted, resetFake } from "../../../../testing/extrasKit";

afterEach(resetFake);

const settings = (
  firstSalaryMonth: string | null,
  divisorConvention: "fixed-26" | "fixed-30" | "calendar" = "fixed-26",
) => ({
  ok: true as const,
  data: { divisorConvention, firstSalaryMonth, updatedAt: null },
});

describe("Divisor card: the first salary month line", () => {
  it("is shown once the BE knows the first salary month", () => {
    renderRouted(<DivisorCard settings={settings("2026-09")} />);
    expect(screen.getByText("Salary in Fenzit starts from September 2026.")).toBeInTheDocument();
  });

  it("is hidden before the first run (null), never printed as 'null' or blank", () => {
    renderRouted(<DivisorCard settings={settings(null)} />);
    expect(screen.queryByText(/Salary in Fenzit starts from/)).toBeNull();
    expect(document.body).not.toHaveTextContent("null");
  });

  it("a malformed month is shown as given rather than crashing", () => {
    renderRouted(<DivisorCard settings={settings("garbage")} />);
    expect(screen.getByText("Salary in Fenzit starts from garbage.")).toBeInTheDocument();
  });
});

describe("Divisor card: the rest", () => {
  it("checks the radio of the saved convention", () => {
    renderRouted(<DivisorCard settings={settings(null, "fixed-30")} />);
    expect(screen.getByRole("radio", { name: /30 days/ })).toBeChecked();
    expect(screen.getByRole("radio", { name: /26 days/ })).not.toBeChecked();
  });

  it("a failed read says so and offers no form", () => {
    renderRouted(<DivisorCard settings={{ ok: false }} />);
    expect(screen.getByText(/could not load how a day/)).toBeInTheDocument();
    expect(screen.queryByRole("radio")).toBeNull();
  });

  it("its explanation is a named tip button wired to a tooltip", () => {
    renderRouted(<DivisorCard settings={settings(null)} />);
    const button = screen.getByRole("button", { name: "What does this setting mean?" });
    const tip = screen.getByRole("tooltip", { hidden: true });
    expect(button).toHaveAttribute("popovertarget", tip.id);
  });
});
