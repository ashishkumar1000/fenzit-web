import { afterEach, describe, expect, it } from "bun:test";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { fake, renderRouted, resetFake } from "../../../../testing/extrasKit";
import type { ExtrasActionResult } from "../../extrasAction";
import { HeadForm } from "./HeadForm";

afterEach(resetFake);

function fill(kind: "flat" | "percent", amount: string): void {
  fireEvent.change(screen.getByLabelText("Deduction name"), { target: { value: "QA Tax" } });
  fireEvent.change(screen.getByLabelText("Deduction type"), { target: { value: kind } });
  const field = screen.getByLabelText(kind === "percent" ? "Percentage" : "Amount per month");
  fireEvent.change(field, { target: { value: amount } });
  fireEvent.blur(field);
}

describe("HeadForm: amount validation", () => {
  it("refuses a zero percent, a percent over 100 and more than 2 decimals before posting", async () => {
    renderRouted(<HeadForm close={() => {}} />);
    for (const bad of ["0", "100.01", "1.234"]) {
      fill("percent", bad);
      expect(screen.getByRole("alert")).toHaveTextContent(
        bad === "0" ? "more than 0 and up to 100" : "from 0 to 100",
      );
      expect((screen.getByRole("button", { name: "Save" }) as HTMLButtonElement).disabled).toBe(
        true,
      );
    }
    expect(fake.posted).toHaveLength(0);
  });

  it("accepts the percent bounds 0.01 through 100 with two decimals", async () => {
    renderRouted(<HeadForm close={() => {}} />);
    fill("percent", "0.01");
    expect(screen.queryByRole("alert")).toBeNull();
    expect((screen.getByRole("button", { name: "Save" }) as HTMLButtonElement).disabled).toBe(
      false,
    );
    fill("percent", "100");
    expect(screen.queryByRole("alert")).toBeNull();
    const save = screen.getByRole("button", { name: "Save" }) as HTMLButtonElement;
    expect(save.disabled).toBe(false);
    fake.result = { kind: "head-save", state: "done" } as unknown as ExtrasActionResult;
    fireEvent.click(save);
    await waitFor(() => expect(fake.posted).toHaveLength(1));
    expect(fake.posted[0]).toMatchObject({ amount: "100", kind: "percent", basis: "gross" });
  });

  it("refuses invalid flat amounts before switching kind or submitting", async () => {
    renderRouted(<HeadForm close={() => {}} />);
    for (const bad of ["0", "-5", "1.234", "abc"]) {
      fill("flat", bad);
      expect(screen.getByRole("alert")).toHaveTextContent("Enter an amount more than 0");
      expect((screen.getByRole("button", { name: "Save" }) as HTMLButtonElement).disabled).toBe(
        true,
      );
    }
    expect(fake.posted).toHaveLength(0);
  });

  it("shows the hint without empty parentheses while the start date is cleared", () => {
    renderRouted(<HeadForm close={() => {}} />);
    fill("flat", "250");
    fireEvent.change(screen.getByLabelText("Starts from"), { target: { value: "" } });
    expect(
      screen.getByText(/Choose the date from which this deduction should start/).textContent,
    ).not.toContain("()");
    expect((screen.getByRole("button", { name: "Save" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("shows an empty-amount error after blur for both kinds", () => {
    renderRouted(<HeadForm close={() => {}} />);
    fireEvent.change(screen.getByLabelText("Deduction name"), { target: { value: "QA Tax" } });
    const flat = screen.getByRole("textbox", { name: "Amount per month" });
    fireEvent.blur(flat);
    expect(screen.getByRole("alert")).toHaveTextContent("Enter an amount.");
    fireEvent.change(screen.getByLabelText("Deduction type"), { target: { value: "percent" } });
    expect(screen.getByRole("alert")).toHaveTextContent("Enter a percentage from 0 to 100.");
  });

  it("waits for blur before showing an amount error", () => {
    renderRouted(<HeadForm close={() => {}} />);
    fireEvent.change(screen.getByLabelText("Deduction name"), { target: { value: "QA Tax" } });
    fireEvent.change(screen.getByLabelText("Deduction type"), { target: { value: "percent" } });
    const field = screen.getByRole("textbox", { name: "Percentage" });
    fireEvent.change(field, { target: { value: "0" } });
    expect(screen.queryByRole("alert")).toBeNull();
    fireEvent.blur(field);
    expect(screen.getByRole("alert")).toHaveTextContent("more than 0 and up to 100");
  });

  it("resolves the success start date through the month-start rule", async () => {
    renderRouted(<HeadForm close={() => {}} />);
    fill("flat", "250.50");
    fireEvent.change(screen.getByLabelText("Starts from"), {
      target: { value: "2026-12-20" },
    });
    fake.result = { kind: "head-save", state: "done" } as unknown as ExtrasActionResult;
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText(/"QA Tax" will be deducted from 1 Jan 2027\./)).toBeTruthy();
  });

  it("resolves an edit's saved legacy mid-month date in the success copy", async () => {
    renderRouted(
      <HeadForm
        close={() => {}}
        head={{
          id: "h-1",
          name: "QA Tax",
          kind: "flat",
          amount: "100.00",
          basis: null,
          effectiveFrom: "2026-12-20",
          active: true,
          updatedAt: "2026-12-20T00:00:00Z",
        }}
      />,
    );
    fake.result = { kind: "head-update", state: "done" } as unknown as ExtrasActionResult;
    fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));
    expect(
      await screen.findByText(/"QA Tax" has been updated\. It applies from 1 Jan 2027\./),
    ).toBeTruthy();
  });
});
