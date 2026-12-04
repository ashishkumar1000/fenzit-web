import { describe, expect, it } from "bun:test";
import { render, screen } from "@testing-library/react";
import { InfoTip } from "./InfoTip";
import { FixTip } from "./FixTip";
import { AmountTip, WageTip } from "./ExtraFormTips";

// happy-dom has no Popover API, so open/close behaviour (light dismiss, Esc,
// :popover-open) is the browser's job and is NOT exercised here: these tests
// pin the wiring the browser needs (invoker attributes, roles, names).

function wiring() {
  const button = screen.getByRole("button");
  const tip = screen.getByRole("tooltip", { hidden: true });
  return { button, tip };
}

describe("InfoTip", () => {
  it("renders a named button that targets a tooltip popover with the same id", () => {
    render(
      <InfoTip label="What does Staged mean?" title="What is Staged?">
        Body text
      </InfoTip>,
    );
    const { button, tip } = wiring();
    expect(screen.getByRole("button", { name: "What does Staged mean?" })).toBe(button);
    expect(button).toHaveAttribute("popovertarget", tip.id);
    expect(button).toHaveAttribute("popovertargetaction", "show");
    expect(tip.id).not.toBe("");
    expect(tip).toHaveAttribute("popover", "auto");
  });

  it("is a plain button that never submits an enclosing form", () => {
    render(
      <form>
        <InfoTip label="Help" title="T">
          x
        </InfoTip>
      </form>,
    );
    expect(screen.getByRole("button", { name: "Help" })).toHaveAttribute("type", "button");
  });

  it("puts the title and the body inside the tooltip, not on the button", () => {
    render(
      <InfoTip label="Help" title="The title">
        <span>The body</span>
      </InfoTip>,
    );
    const { button, tip } = wiring();
    expect(tip).toHaveTextContent("The title");
    expect(tip).toHaveTextContent("The body");
    expect(button).not.toHaveTextContent("The body");
  });

  it("gives every tip on a page its own id", () => {
    render(
      <>
        <InfoTip label="One" title="1">
          a
        </InfoTip>
        <InfoTip label="Two" title="2">
          b
        </InfoTip>
      </>,
    );
    const ids = screen.getAllByRole("tooltip", { hidden: true }).map((t) => t.id);
    expect(new Set(ids).size).toBe(2);
    expect(screen.getByRole("button", { name: "One" })).toHaveAttribute("popovertarget", ids[0]);
    expect(screen.getByRole("button", { name: "Two" })).toHaveAttribute("popovertarget", ids[1]);
  });

  it("hides the decorative icon from assistive tech", () => {
    render(
      <InfoTip label="Help" title="T">
        x
      </InfoTip>,
    );
    expect(wiring().button.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
  });
});

describe("The extra payment tips", () => {
  it("FixTip explains the remedy in plain words, including the minus case", () => {
    render(<FixTip />);
    expect(
      screen.getByRole("button", { name: "What does Fix with a new line mean?" }),
    ).toBeInTheDocument();
    const tip = screen.getByRole("tooltip", { hidden: true });
    expect(tip).toHaveTextContent("already paid");
    expect(tip).toHaveTextContent("-1000");
    expect(tip).not.toHaveTextContent(/Technician/);
  });

  it("AmountTip shows how to type an earning and a cut", () => {
    render(<AmountTip />);
    const tip = screen.getByRole("tooltip", { hidden: true });
    expect(screen.getByRole("button", { name: "How do I enter the amount?" })).toBeInTheDocument();
    expect(tip).toHaveTextContent("5000");
    expect(tip).toHaveTextContent("-500");
  });

  it("WageTip says when to tick and what PF is, and that bonuses are not ticked", () => {
    render(<WageTip />);
    const tip = screen.getByRole("tooltip", { hidden: true });
    expect(tip).toHaveTextContent("Provident Fund");
    expect(tip).toHaveTextContent("Bonus, incentive, overtime");
  });
});
