import { afterEach, describe, expect, it } from "bun:test";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { ExtrasPanel } from "./ExtrasPanel";
import {
  fake,
  offCycleRow,
  panelData,
  renderRouted,
  resetFake,
} from "../../../../testing/extrasKit";

afterEach(resetFake);

const group = (over: Partial<Parameters<typeof offCycleRow>[0]> = {}) =>
  offCycleRow({
    id: "oc-g1",
    label: "Loan EMI",
    month: "2026-11",
    repeatGroupId: "11111111-1111-4111-8111-111111111111",
    repeatSummary: { lastMonth: "2027-03", stagedLeft: 5, nextStagedMonth: "2026-12" },
    ...over,
  });

function openCancel(line: ReturnType<typeof offCycleRow>, name: string) {
  renderRouted(
    <ExtrasPanel data={panelData({ lines: { ok: true, data: [line] }, allLines: [line] })} />,
  );
  fireEvent.click(screen.getByRole("button", { name }));
}

describe("Cancel dialog: the question", () => {
  it("one line names the person, the reason, the signed amount and the month", () => {
    openCancel(offCycleRow({ amount: -500, label: "Advance" }), "Cancel Advance for Asha V");
    expect(
      screen.getByRole("heading", {
        name: "Cancel Asha V's Advance (−₹500.00) for November 2026?",
      }),
    ).toBeInTheDocument();
    expect(screen.queryByText("Lines already paid stay.")).toBeNull();
  });

  it("a repeat group says how many remain and from which month, never the last month", () => {
    openCancel(group(), "Cancel remaining months of Loan EMI for Asha V");
    expect(
      screen.getByRole("heading", {
        name: "Cancel the 5 remaining Loan EMI lines, from December 2026?",
      }),
    ).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /remaining Loan EMI/ }).textContent).not.toMatch(
      /March 2027/,
    );
    expect(screen.getByText("Lines already paid stay.")).toBeInTheDocument();
  });

  it("exactly one remaining line is worded in the singular, with no range", () => {
    openCancel(
      group({ repeatSummary: { lastMonth: "2026-12", stagedLeft: 1, nextStagedMonth: "2026-12" } }),
      "Cancel remaining months of Loan EMI for Asha V",
    );
    expect(
      screen.getByRole("heading", {
        name: "Cancel the remaining Loan EMI line for December 2026?",
      }),
    ).toBeInTheDocument();
  });

  it("a repeat ending in another year still names only the first remaining month", () => {
    openCancel(
      group({ repeatSummary: { lastMonth: "2027-02", stagedLeft: 3, nextStagedMonth: "2026-12" } }),
      "Cancel remaining months of Loan EMI for Asha V",
    );
    expect(
      screen.getByRole("heading", {
        name: "Cancel the 3 remaining Loan EMI lines, from December 2026?",
      }),
    ).toBeInTheDocument();
  });
});

describe("Cancel dialog: acting on it", () => {
  it("Keep it is the first focus and closes without posting", () => {
    openCancel(offCycleRow({}), "Cancel Festival bonus for Asha V");
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Keep it" }));
    fireEvent.click(screen.getByRole("button", { name: "Keep it" }));
    expect(document.querySelector('dialog[aria-label="Cancel extra payment"]')).not.toHaveAttribute(
      "open",
    );
    expect(fake.posted).toHaveLength(0);
  });

  it("confirming a single line posts its id", async () => {
    fake.result = { kind: "extra-cancel", state: "done", message: "Cancelled." };
    openCancel(offCycleRow({ id: "oc-77" }), "Cancel Festival bonus for Asha V");
    fireEvent.click(screen.getByRole("button", { name: "Cancel payment" }));
    await waitFor(() => expect(fake.posted).toHaveLength(1));
    expect(fake.posted[0]).toMatchObject({ intent: "extra-cancel", lineId: "oc-77" });
  });

  it("confirming a group posts the group id, not a line id", async () => {
    fake.result = { kind: "extra-cancel-group", state: "done", message: "Cancelled." };
    openCancel(group(), "Cancel remaining months of Loan EMI for Asha V");
    fireEvent.click(screen.getByRole("button", { name: "Cancel remaining months" }));
    await waitFor(() => expect(fake.posted).toHaveLength(1));
    expect(fake.posted[0]).toMatchObject({
      intent: "extra-cancel-group",
      groupId: "11111111-1111-4111-8111-111111111111",
    });
    expect(fake.posted[0].lineId).toBeUndefined();
  });

  it("success closes the dialog and announces the sentence", async () => {
    fake.result = { kind: "extra-cancel", state: "done", message: "Festival bonus cancelled." };
    openCancel(offCycleRow({}), "Cancel Festival bonus for Asha V");
    fireEvent.click(screen.getByRole("button", { name: "Cancel payment" }));
    await waitFor(() => expect(screen.getByText("Festival bonus cancelled.")).toBeInTheDocument());
    expect(document.querySelector('dialog[aria-label="Cancel extra payment"]')).not.toHaveAttribute(
      "open",
    );
  });

  it("a refusal stays in the dialog, verbatim, and both buttons work again", async () => {
    fake.result = { kind: "extra-cancel", state: "error", message: "A salary run is in progress." };
    openCancel(offCycleRow({}), "Cancel Festival bonus for Asha V");
    fireEvent.click(screen.getByRole("button", { name: "Cancel payment" }));
    expect(await screen.findByText("A salary run is in progress.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cancel payment" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Keep it" })).toBeEnabled();
    expect(document.querySelector('dialog[aria-label="Cancel extra payment"]')).toHaveAttribute(
      "open",
    );
  });

  it("while posting, both buttons are disabled and Esc is held", async () => {
    let release: () => void = () => {};
    fake.gate = new Promise<void>((r) => (release = r));
    fake.result = { kind: "extra-cancel", state: "done", message: "Done." };
    openCancel(offCycleRow({}), "Cancel Festival bonus for Asha V");
    fireEvent.click(screen.getByRole("button", { name: "Cancel payment" }));
    const busy = await screen.findByRole("button", { name: /Cancelling/ });
    expect(busy).toBeDisabled();
    expect(screen.getByRole("button", { name: "Keep it" })).toBeDisabled();
    const dialog = document.querySelector(
      'dialog[aria-label="Cancel extra payment"]',
    ) as HTMLDialogElement;
    expect(dialog.dispatchEvent(new Event("cancel", { cancelable: true }))).toBe(false);
    release();
    await waitFor(() => expect(screen.getByText("Done.")).toBeInTheDocument());
  });

  it("reopening shows no trace of the last answer", async () => {
    fake.result = { kind: "extra-cancel", state: "error", message: "Old refusal." };
    openCancel(offCycleRow({}), "Cancel Festival bonus for Asha V");
    fireEvent.click(screen.getByRole("button", { name: "Cancel payment" }));
    await screen.findByText("Old refusal.");
    fireEvent.click(screen.getByRole("button", { name: "Keep it" }));
    fireEvent.click(screen.getByRole("button", { name: "Cancel Festival bonus for Asha V" }));
    expect(screen.queryByText("Old refusal.")).toBeNull();
  });
});
