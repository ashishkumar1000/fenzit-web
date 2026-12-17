import { afterEach, describe, expect, it } from "bun:test";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { TRIAL_DAYS } from "../../../config/trial";
import { ruleDeclarations } from "../../../testing/cssRules";
import { readCssModule } from "../../../testing/cssSource";
import { PRICE_PROMISE, PRICING_CALCULATOR, SLIDER } from "../pricingCopy";
import { SavingsCalculator } from "./SavingsCalculator";

afterEach(cleanup);

describe("SavingsCalculator", () => {
  it("shows truthful trial facts and updates the team-size value from the slider", () => {
    render(<SavingsCalculator />);

    const slider = screen.getByRole("slider", { name: PRICING_CALCULATOR.sliderLabel });
    const initialLabel = `${SLIDER.initial} team members`;
    const initialValueText = screen.getByText(initialLabel);
    expect(initialValueText).toBeInTheDocument();
    expect(slider).toHaveAttribute("aria-valuetext", initialLabel);

    const describedBy = slider.getAttribute("aria-describedby");
    expect(describedBy).not.toBeNull();
    const hint = document.getElementById(describedBy ?? "");
    expect(hint).not.toBeNull();
    expect(hint).not.toBe(initialValueText);
    expect(hint).toHaveTextContent(PRICING_CALCULATOR.text);
    expect(initialValueText.id).not.toBe(describedBy);

    expect(screen.getByText(`${TRIAL_DAYS} days`)).toBeInTheDocument();
    expect(screen.getByText("Every feature")).toBeInTheDocument();
    expect(screen.getByText("No card")).toBeInTheDocument();
    expect(screen.getByText(PRICE_PROMISE)).toBeInTheDocument();

    fireEvent.change(slider, { target: { value: String(SLIDER.max) } });
    expect(screen.getByText(`${SLIDER.max} team members`)).toBeInTheDocument();
    expect(slider).toHaveAttribute("aria-valuetext", `${SLIDER.max} team members`);
    expect(slider).toHaveAttribute("aria-describedby", describedBy);

    fireEvent.change(slider, { target: { value: String(SLIDER.min) } });
    expect(screen.getByText(`${SLIDER.min} team members`)).toBeInTheDocument();
    expect(slider).toHaveAttribute("aria-valuetext", `${SLIDER.min} team members`);
  });
});

describe("SavingsCalculator layout contract", () => {
  const css = readCssModule(import.meta.dir, "SavingsCalculator.module.css");

  it("keeps the stats in a 2x2 grid on normal widths and lets tiles shrink", () => {
    expect(ruleDeclarations(css, ".stats")["grid-template-columns"]).toBe(
      "repeat(2, minmax(0, 1fr))",
    );
    expect(ruleDeclarations(css, ".stat")["grid-template-columns"]).toBe("minmax(0, 1fr)");
    expect(
      ruleDeclarations(css, [".layout", ".intro", ".sliderHead", ".stats", ".stat"])["min-width"],
    ).toBe("0");
    expect(ruleDeclarations(css, ".statValue")["overflow-wrap"]).toBe("normal");
    expect(
      ruleDeclarations(css, ".layout", { media: "@media (min-width: 768px)" })[
        "grid-template-columns"
      ],
    ).toBe("1fr 1fr");
  });

  it("stacks the zoomed split layout before stat tiles can overflow the page", () => {
    expect(ruleDeclarations(css, ".section")["container-name"]).toBe("calculator");
    expect(ruleDeclarations(css, ".section")["container-type"]).toBe("inline-size");
    const wideZoom = "@container calculator (max-width: 42em)";
    expect(ruleDeclarations(css, ".layout", { media: wideZoom })["grid-template-columns"]).toBe(
      "minmax(0, 1fr)",
    );
    const narrowZoom = "@container calculator (max-width: 15em)";
    expect(ruleDeclarations(css, ".stats", { media: narrowZoom })["grid-template-columns"]).toBe(
      "minmax(0, 1fr)",
    );
    expect(ruleDeclarations(css, ".stat", { media: narrowZoom }).padding).toBe("var(--space-2)");
    expect(ruleDeclarations(css, ".statValue", { media: narrowZoom })["font-size"]).toBe(
      "var(--font-size-lg)",
    );
  });

  it("keeps small-width stat tiles compact without changing normal font sizes", () => {
    const narrow = "@media (max-width: 389px)";
    expect(ruleDeclarations(css, ".layout", { media: narrow }).padding).toBe("var(--space-4)");
    expect(ruleDeclarations(css, ".stat", { media: narrow }).padding).toBe("var(--space-3)");
    expect(ruleDeclarations(css, ".statValue", { media: narrow })["font-size"]).toBe(
      "var(--font-size-lg)",
    );
    expect(ruleDeclarations(css, ".statValue")["font-size"]).toBe("var(--font-size-xl)");
  });
});
