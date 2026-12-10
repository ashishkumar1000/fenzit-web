import { describe, expect, it } from "bun:test";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { jsonResponse, sentRequests, setRespond } from "../testing/fetchMock";
import {
  BASIC_ID,
  HRA_ID,
  lastSent,
  payroll,
  payrollStandard,
  renderPayrollAt,
  setUpPayrollPageTests,
} from "../testing/payrollPageKit";
import { PREVIEW_DEBOUNCE_MS } from "../features/admin/components/payroll/useStructurePreview";
import type { StructureLineInput } from "../features/admin/payrollApi";
import type { SalaryStructurePreviewView } from "../features/admin/payrollViews";

/**
 * The structure editor's running monthly gross. The fake BE prices a draft
 * through `payroll.previewAnswer` — the tests seed a fixed answer so what is
 * asserted is the round trip (this draft was asked about, that figure is
 * shown), never arithmetic done here.
 */

setUpPayrollPageTests();

const PREVIEW = "/salary-structures/preview";

/** The page's first paint loads the whole payroll tab, and a figure needs a
 *  debounce plus a round trip: both are slower than the default second on a
 *  busy machine, and neither is what this file is testing. */
const ENOUGH = { timeout: 5000 };

/** The answer the tests seed: the draft's own first amount, said back. */
function echo(lines: StructureLineInput[]): SalaryStructurePreviewView {
  return {
    monthlyGross: lines[0]?.amount ?? "0.00",
    lines: lines.map((line) => ({
      componentId: line.componentId,
      componentName: "",
      computedAmount: line.amount ?? "0.00",
    })),
  };
}

/** The save row's own words, label and figure together — the gross and a
 *  line's amount can be the same number, so they must not be told apart by
 *  the money alone. */
function grossRow(): string {
  return screen.getByText("Monthly gross").parentElement?.textContent ?? "";
}

function previewCalls(): number {
  return sentRequests().filter((request) => request.url.endsWith(PREVIEW)).length;
}

async function openEditor(): Promise<void> {
  renderPayrollAt("/admin/company/payroll?tab=structures&employee=u-a");
  await screen.findByText("Add Salary Structure", undefined, ENOUGH);
  fireEvent.click(screen.getByRole("button", { name: "Add Salary Structure" }));
}

function addComponent(name: RegExp): void {
  fireEvent.click(screen.getByRole("button", { name: /Add a component/ }));
  fireEvent.click(screen.getByRole("option", { name }));
}

function typeAmount(label: string, value: string): void {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

/** Waits past the debounce, so "no request" means the editor chose not to
 *  ask rather than "the timer had not run yet". */
async function pastDebounce(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, PREVIEW_DEBOUNCE_MS + 150));
}

describe("Structure editor: the monthly gross", () => {
  it("shows the figure the backend works out, and asks again when a line changes", async () => {
    payroll.previewAnswer = echo;
    await openEditor();
    addComponent(/^Basic salary$/);
    typeAmount("Basic salary amount", "20000");

    // The answer has not landed yet: a quiet note, and never a ₹0.00 that
    // would read as a computed amount.
    expect(grossRow()).toContain("Working it out…");
    expect(screen.queryByText("₹0.00")).toBeNull();

    await waitFor(() => expect(grossRow()).toContain("₹20,000.00"), ENOUGH);

    typeAmount("Basic salary amount", "30000");
    await waitFor(() => expect(grossRow()).toContain("₹30,000.00"), ENOUGH);
    // The overtaken figure is gone, not merely hidden behind the new one.
    expect(grossRow()).not.toContain("₹20,000.00");
  });

  it("never lets a late answer stand in for a newer draft", async () => {
    /** The first draft's answer, held until after the second has landed. */
    const held: Array<(answer: Response) => void> = [];
    setRespond((url) => {
      if (!url.endsWith(PREVIEW)) return payrollStandard(url);
      const sent = sentRequests().at(-1)?.body as { lines?: StructureLineInput[] } | undefined;
      const lines = sent?.lines ?? [];
      if (lines[0]?.amount === "20000.00") {
        return new Promise<Response>((resolve) => {
          held.push(resolve);
        });
      }
      return jsonResponse(echo(lines));
    });
    await openEditor();
    addComponent(/^Basic salary$/);
    typeAmount("Basic salary amount", "20000");
    await waitFor(() => expect(previewCalls()).toBe(1), ENOUGH);

    typeAmount("Basic salary amount", "30000");
    await waitFor(() => expect(grossRow()).toContain("₹30,000.00"), ENOUGH);

    // Now let the older draft's answer arrive, priced as it was asked.
    expect(held).toHaveLength(1);
    held[0]?.(jsonResponse(echo([{ componentId: BASIC_ID, amount: "20000.00" }])));

    // Give the stale answer every chance to overwrite the newer figure.
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(grossRow()).toContain("₹30,000.00");
    expect(grossRow()).not.toContain("₹20,000.00");
    expect(screen.queryByText("₹20,000.00")).toBeNull();
  });

  it("asks for nothing while the draft cannot be saved, and keeps Save's reason", async () => {
    payroll.previewAnswer = echo;
    await openEditor();
    addComponent(/^Basic salary$/);

    // The same gap that blocks Save: no amount yet.
    expect(screen.getByRole("button", { name: "Save Salary Structure" })).toBeDisabled();
    expect(screen.getByText("Enter an amount for Basic salary before saving.")).toBeInTheDocument();
    expect(screen.queryByText("Monthly gross")).toBeNull();

    await pastDebounce();
    expect(previewCalls()).toBe(0);
    expect(screen.queryByText("Monthly gross")).toBeNull();
    expect(screen.getByRole("button", { name: "Save Salary Structure" })).toBeDisabled();
  });

  it("says the figure is unavailable when the backend cannot price the draft, and leaves Save usable", async () => {
    payroll.refusals = {
      [`POST ${PREVIEW}`]: {
        status: 422,
        body: { error_code: "VALIDATION_ERROR", message: "This formula circles back on itself." },
      },
    };
    await openEditor();
    addComponent(/^Basic salary$/);
    typeAmount("Basic salary amount", "20000");

    await screen.findByText("We could not work out the monthly gross yet.", undefined, ENOUGH);
    // No invented figure, and the save is not held hostage by the preview.
    expect(grossRow()).not.toContain("₹");
    const save = screen.getByRole("button", { name: "Save Salary Structure" });
    expect(save).toBeEnabled();

    fireEvent.click(save);
    await waitFor(() => {
      expect(lastSent("/members/u-a/salary-structures", "PUT").body).toEqual({
        effectiveFrom: expect.any(String),
        lines: [{ componentId: BASIC_ID, amount: "20000.00" }],
      });
    }, ENOUGH);
  });

  it("shows each line's computed amount from the same answer", async () => {
    payroll.previewAnswer = (lines) => ({
      monthlyGross: "28000.00",
      lines: lines.map((line) => ({
        componentId: line.componentId,
        componentName: "",
        computedAmount: line.componentId === BASIC_ID ? "20000.00" : "8000.00",
      })),
    });
    await openEditor();
    addComponent(/^Basic salary$/);
    typeAmount("Basic salary amount", "20000");
    addComponent(/^House rent allowance$/);
    typeAmount("House rent allowance amount", "8000");

    await waitFor(() => expect(grossRow()).toContain("₹28,000.00"), ENOUGH);

    // The body is the save's own lines: the preview prices exactly what the
    // PUT would carry, and nothing about the start date.
    expect(
      sentRequests()
        .filter((r) => r.url.endsWith(PREVIEW))
        .at(-1)?.body,
    ).toEqual({
      lines: [
        { componentId: BASIC_ID, amount: "20000.00" },
        { componentId: HRA_ID, amount: "8000.00" },
      ],
    });

    const basicRow = screen.getByText("Basic salary").closest("div");
    const hraRow = screen.getByText("House rent allowance").closest("div");
    expect(basicRow).not.toBeNull();
    expect(hraRow).not.toBeNull();
    // The percentage line's rupees are the backend's, never derived here.
    expect(within(basicRow as HTMLElement).getByText("₹20,000.00")).toBeInTheDocument();
    expect(within(hraRow as HTMLElement).getByText("₹8,000.00")).toBeInTheDocument();
  });
});
