import { afterEach, describe, expect, it } from "bun:test";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { ExtrasPanel } from "./ExtrasPanel";
import { ExtraForm } from "./ExtraForm";
import {
  fake,
  offCycleRow,
  panelData,
  renderRouted,
  resetFake,
} from "../../../../testing/extrasKit";

afterEach(resetFake);

const PF_BOX = /salary owed from an earlier month/;
const ACK = /company is responsible for this deduction/;

function openAdd() {
  renderRouted(<ExtrasPanel data={panelData()} />);
  fireEvent.click(screen.getByRole("button", { name: "Add extra payment" }));
}
const amountBox = () => screen.getByRole("textbox", { name: /Amount/ });
const type = (box: HTMLElement, value: string) => fireEvent.change(box, { target: { value } });
const dialog = () => screen.getByRole("dialog", { name: /extra payment/ });

describe("Add form: the sign of the amount", () => {
  it("shows neither the PF box nor the acknowledgment before an amount is typed", () => {
    openAdd();
    expect(screen.queryByText(PF_BOX)).toBeNull();
    expect(screen.queryByText(ACK)).toBeNull();
  });

  it("a positive amount offers the PF box and no acknowledgment", () => {
    openAdd();
    type(amountBox(), "5000");
    expect(screen.getByText(PF_BOX)).toBeInTheDocument();
    expect(screen.queryByText(ACK)).toBeNull();
  });

  it("flipping to negative hides the PF box and asks for the acknowledgment", () => {
    openAdd();
    type(amountBox(), "5000");
    type(amountBox(), "-500");
    expect(screen.queryByText(PF_BOX)).toBeNull();
    expect(screen.getByText(ACK)).toBeInTheDocument();
  });

  it("flipping back to positive removes the acknowledgment again", () => {
    openAdd();
    type(amountBox(), "-500");
    type(amountBox(), "500");
    expect(screen.queryByText(ACK)).toBeNull();
    expect(screen.getByText(PF_BOX)).toBeInTheDocument();
  });

  it("accepts the typographic minus a phone keyboard may produce", () => {
    openAdd();
    type(amountBox(), "−500");
    expect(screen.getByText(ACK)).toBeInTheDocument();
  });

  it("zero or junk shows neither box", () => {
    openAdd();
    for (const junk of ["0", "abc", "--5", "1.234"]) {
      type(amountBox(), junk);
      expect(screen.queryByText(PF_BOX)).toBeNull();
      expect(screen.queryByText(ACK)).toBeNull();
    }
  });
});

describe("Add form: the amount hint", () => {
  it("is absent until something valid is typed", () => {
    openAdd();
    expect(dialog()).not.toHaveTextContent(/Earning|Recovery/);
    type(amountBox(), "abc");
    expect(dialog()).not.toHaveTextContent(/Earning|Recovery/);
  });

  it("says Earning for a positive amount and Recovery for a negative one", () => {
    openAdd();
    type(amountBox(), "100");
    expect(screen.getByText("Earning")).toBeInTheDocument();
    type(amountBox(), "-100");
    expect(screen.getByText("Recovery")).toBeInTheDocument();
    expect(screen.queryByText("Earning")).toBeNull();
  });
});

describe("Add form: Save", () => {
  const fill = () => {
    fireEvent.click(screen.getByRole("button", { name: /Employee/ }));
    fireEvent.click(screen.getByRole("option", { name: /Asha V/ }));
    type(screen.getByRole("textbox", { name: "Reason" }), "Advance");
  };

  it("is blocked until the recovery is acknowledged, and posts nothing meanwhile", () => {
    openAdd();
    fill();
    type(amountBox(), "-500");
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
    expect(fake.posted).toHaveLength(0);
    fireEvent.click(screen.getByRole("checkbox", { name: ACK }));
    expect(screen.getByRole("button", { name: "Save" })).toBeEnabled();
  });

  it("an empty reason is refused with a sentence and nothing is posted", () => {
    openAdd();
    fireEvent.click(screen.getByRole("button", { name: /Employee/ }));
    fireEvent.click(screen.getByRole("option", { name: /Asha V/ }));
    type(amountBox(), "100");
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(screen.getByText("Enter a reason.")).toBeInTheDocument();
    expect(fake.posted).toHaveLength(0);
  });

  it("no employee chosen is refused", () => {
    openAdd();
    type(screen.getByRole("textbox", { name: "Reason" }), "Bonus");
    type(amountBox(), "100");
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(screen.getByText("Choose an employee.")).toBeInTheDocument();
    expect(fake.posted).toHaveLength(0);
  });

  it("an unparsable amount shows the amount sentence", () => {
    openAdd();
    type(amountBox(), "12abc");
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(
      screen.getByText("Enter an amount, like 5000 or -500. It cannot be zero."),
    ).toBeInTheDocument();
  });

  it("is disabled and says Saving while the save is in flight", async () => {
    let release: () => void = () => {};
    fake.gate = new Promise<void>((r) => (release = r));
    fake.result = { kind: "extra-add", state: "done", message: "Saved." };
    openAdd();
    fill();
    type(amountBox(), "100");
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    const saving = await screen.findByRole("button", { name: /Saving/ });
    expect(saving).toBeDisabled();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
    release();
    await screen.findByText("Extra payment saved");
  });

  it("posts a recovery with the acknowledgment and never as a wage line", async () => {
    fake.result = { kind: "extra-add", state: "done", message: "Saved." };
    openAdd();
    fill();
    type(amountBox(), "-500");
    fireEvent.click(screen.getByRole("checkbox", { name: ACK }));
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(fake.posted).toHaveLength(1));
    expect(fake.posted[0]).toMatchObject({
      intent: "extra-add",
      membershipId: "m-1",
      amount: "-500",
      acknowledged: "true",
      wage: "false",
      month: "2026-11",
    });
    expect(fake.posted[0].idempotencyKey).toBeTruthy();
  });

  it("shows the refusal verbatim and puts focus in the Reason field", async () => {
    fake.result = { kind: "extra-add", state: "error", message: "November 2026 is locked." };
    openAdd();
    fill();
    type(amountBox(), "100");
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByText("November 2026 is locked.");
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole("textbox", { name: "Reason" })),
    );
  });
});

describe("Edit form: the acknowledgment is re-asked only for a changed negative amount", () => {
  const recovery = offCycleRow({ id: "oc-5", amount: -500, label: "Advance", acknowledged: true });
  function openEdit() {
    renderRouted(
      <ExtrasPanel
        data={panelData({ lines: { ok: true, data: [recovery] }, allLines: [recovery] })}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Edit Advance for Asha V" }));
  }

  it("untouched amount: no acknowledgment, Save enabled (only the reason may change)", () => {
    openEdit();
    expect(screen.getByRole("dialog", { name: "Edit extra payment" })).toBeInTheDocument();
    expect(screen.queryByText(ACK)).toBeNull();
    expect(screen.getByRole("button", { name: "Save" })).toBeEnabled();
  });

  it("a different negative amount asks again and blocks Save", () => {
    openEdit();
    type(amountBox(), "-600");
    expect(screen.getByText(ACK)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
  });

  it("typing the original amount back stops asking", () => {
    openEdit();
    type(amountBox(), "-600");
    type(amountBox(), "-500");
    expect(screen.queryByText(ACK)).toBeNull();
  });

  it("changing a positive line to negative asks", () => {
    const earning = offCycleRow({ id: "oc-6", label: "Bonus", amount: 500 });
    renderRouted(
      <ExtrasPanel
        data={panelData({ lines: { ok: true, data: [earning] }, allLines: [earning] })}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Edit Bonus for Asha V" }));
    expect(screen.queryByText(ACK)).toBeNull();
    type(amountBox(), "-500");
    expect(screen.getByText(ACK)).toBeInTheDocument();
  });
});

describe("Add form: key reuse, missing editor and repeat preview boundary", () => {
  it("rotates the idempotency key after a reused-key refusal", async () => {
    fake.result = {
      kind: "extra-add",
      state: "error",
      message: "This request ID was used with a different body",
      code: "IDEMPOTENCY_KEY_REUSED",
    };
    openAdd();
    fireEvent.click(screen.getByRole("button", { name: /Employee/ }));
    fireEvent.click(screen.getByRole("option", { name: /Asha V/ }));
    type(screen.getByRole("textbox", { name: "Reason" }), "Bonus");
    type(amountBox(), "100");
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByText("This request ID was used with a different body");
    await waitFor(() => expect(fake.posted).toHaveLength(1));

    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(fake.posted).toHaveLength(2));
    expect(fake.posted[1].idempotencyKey).not.toBe(fake.posted[0].idempotencyKey);
  });

  it("keeps an edited line's former employee selectable when they left the roster", () => {
    const orphan = offCycleRow({
      id: "oc-9",
      membershipId: "m-gone",
      employeeName: null,
      employeeUserId: null,
      label: "Advance",
      amount: 500,
    });
    renderRouted(
      <ExtraForm
        request={{ mode: "edit", line: orphan }}
        salaryMonth="2026-11"
        members={[]}
        close={() => {}}
        setLocked={() => {}}
        addAnother={() => {}}
        openExisting={() => {}}
      />,
    );
    expect(screen.getByRole("button", { name: /Employee/ })).toHaveTextContent("Unknown employee");
  });

  it("hides the repeat preview while the month count is invalid", () => {
    openAdd();
    fireEvent.click(screen.getByRole("checkbox", { name: /Repeat every month/ }));
    type(amountBox(), "500");
    expect(screen.getByText(/2 lines:/)).toBeInTheDocument();
    const months = screen.getByRole("textbox", { name: "For how many months" });
    type(months, "1");
    fireEvent.blur(months);
    expect(screen.queryByText(/lines:/)).toBeNull();
    expect(screen.getByText("Choose 2 to 12 months.")).toBeInTheDocument();
  });
});
