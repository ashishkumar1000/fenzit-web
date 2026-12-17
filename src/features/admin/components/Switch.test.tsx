import { describe, expect, it } from "bun:test";
import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { Switch } from "./Switch";

function Harness() {
  const [checked, setChecked] = useState(true);
  return <Switch checked={checked} name="Payslips" onChange={setChecked} />;
}

describe("Switch", () => {
  it("announces its current state in its name and flips on click", () => {
    render(<Harness />);
    const on = screen.getByRole("switch", { name: "Payslips, on" });
    expect(on).toHaveAttribute("aria-checked", "true");
    expect(on).toHaveAttribute("data-on");

    fireEvent.click(on);
    const off = screen.getByRole("switch", { name: "Payslips, off" });
    expect(off).toHaveAttribute("aria-checked", "false");
    expect(off).not.toHaveAttribute("data-on");

    fireEvent.click(off);
    expect(screen.getByRole("switch", { name: "Payslips, on" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
  });

  it("does not fire while disabled or busy, and marks the busy state", () => {
    let changes = 0;
    const onChange = () => {
      changes += 1;
    };
    const { rerender } = render(
      <Switch checked={false} name="Payslips" disabled onChange={onChange} />,
    );
    const disabled = screen.getByRole("switch", { name: "Payslips, off" });
    expect(disabled).toBeDisabled();
    fireEvent.click(disabled);
    expect(changes).toBe(0);

    rerender(<Switch checked={false} name="Payslips" busy onChange={onChange} />);
    const busy = screen.getByRole("switch", { name: "Payslips, off" });
    expect(busy).toBeDisabled();
    expect(busy).toHaveAttribute("aria-busy", "true");
    fireEvent.click(busy);
    expect(changes).toBe(0);
  });
});
