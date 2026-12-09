import { afterEach, describe, expect, it } from "bun:test";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { EsiNumberField, esiNumberError } from "./EsiNumberField";

afterEach(cleanup);

/**
 * The ESI number is optional (an employee without one is simply never
 * deducted) but never partial: exactly ten digits or nothing. The same
 * shape is enforced by the BE; this is the form's copy of the rule.
 */

function renderField(value: string) {
  return render(<EsiNumberField id="esi-number" value={value} onChange={() => {}} />);
}

describe("ESI number: the shape", () => {
  it("accepts an empty field — not carrying a number is legitimate", () => {
    expect(esiNumberError("")).toBeNull();
    expect(esiNumberError("   ")).toBeNull();
  });

  it("accepts exactly ten digits, ignoring surrounding spaces", () => {
    expect(esiNumberError("1234567890")).toBeNull();
    expect(esiNumberError(" 1234567890 ")).toBeNull();
  });

  it.each(["123456789", "12345678901", "12345abcde", "1234 56789", "१२३४५६७८९०"])(
    "refuses %s",
    (value) => {
      expect(esiNumberError(value)).toBe("An ESI number is 10 digits.");
    },
  );
});

describe("ESI number: the field", () => {
  it("says what the number unlocks and starts clean when empty", () => {
    renderField("");
    expect(
      screen.getByText("ESI is deducted only when the employee has an ESI number and is covered."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("waits until the field is left before warning about a partial number", () => {
    renderField("123456789");
    expect(screen.queryByRole("alert")).toBeNull();
    fireEvent.blur(screen.getByLabelText("ESI number"));
    expect(screen.getByRole("alert")).toHaveTextContent("An ESI number is 10 digits.");
    expect(screen.getByLabelText("ESI number")).toHaveAttribute("aria-invalid", "true");
  });

  it("shows the inline error for an eleven-digit number after leaving", () => {
    renderField("12345678901");
    fireEvent.blur(screen.getByLabelText("ESI number"));
    expect(screen.getByRole("alert")).toHaveTextContent("An ESI number is 10 digits.");
  });

  it("clears the error once the number is complete", () => {
    const { rerender } = renderField("123456789");
    fireEvent.blur(screen.getByLabelText("ESI number"));
    expect(screen.getByRole("alert")).toBeInTheDocument();
    rerender(<EsiNumberField id="esi-number" value="1234567890" onChange={() => {}} />);
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
