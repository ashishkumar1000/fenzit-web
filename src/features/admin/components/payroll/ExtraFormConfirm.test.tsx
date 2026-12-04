import { afterEach, describe, expect, it } from "bun:test";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { ExtrasPanel } from "./ExtrasPanel";
import { fake, panelData, renderRouted, resetFake } from "../../../../testing/extrasKit";

// The over-salary question (FR10): "Save" there posts confirmOver=true, so it
// must only ever confirm the values the owner was warned about.

afterEach(resetFake);

const WARNING = "This is more than Asha V's monthly salary.";
const amountBox = () => screen.getByRole("textbox", { name: /Amount/ });
const type = (box: HTMLElement, value: string) => fireEvent.change(box, { target: { value } });

async function reachConfirm() {
  fake.result = { kind: "extra-add", state: "confirm", message: WARNING };
  renderRouted(<ExtrasPanel data={panelData()} />);
  fireEvent.click(screen.getByRole("button", { name: "Add extra payment" }));
  fireEvent.click(screen.getByRole("button", { name: /Employee/ }));
  fireEvent.click(screen.getByRole("option", { name: /Asha V/ }));
  type(screen.getByRole("textbox", { name: "Reason" }), "Bonus");
  type(amountBox(), "40000");
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  await screen.findByText(WARNING);
}

describe("Add form: the over-salary confirm state", () => {
  it("shows the warning with Go back, and the first post carried no confirmOver", async () => {
    await reachConfirm();
    expect(screen.getByRole("button", { name: "Go back" })).toBeInTheDocument();
    expect(fake.posted).toHaveLength(1);
    expect(fake.posted[0].confirmOver).toBeUndefined();
  });

  it("confirming posts confirmOver=true with the warned values", async () => {
    await reachConfirm();
    fake.result = { kind: "extra-add", state: "done", message: "Saved." };
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(fake.posted).toHaveLength(2));
    expect(fake.posted[1]).toMatchObject({ confirmOver: "true", amount: "40000" });
  });

  it("editing the amount withdraws the warning and brings the plain Cancel/Save back", async () => {
    await reachConfirm();
    type(amountBox(), "45000");
    expect(screen.queryByText(WARNING)).toBeNull();
    expect(screen.queryByRole("button", { name: "Go back" })).toBeNull();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save" })).toBeEnabled();
  });

  it("a Save after editing the amount never posts confirmOver", async () => {
    await reachConfirm();
    type(amountBox(), "45000");
    fake.result = { kind: "extra-add", state: "confirm", message: WARNING };
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(fake.posted).toHaveLength(2));
    expect(fake.posted[1].amount).toBe("45000");
    expect(fake.posted[1].confirmOver).toBeUndefined();
  });

  it("changing the employee also withdraws the warning", async () => {
    await reachConfirm();
    fireEvent.click(screen.getByRole("button", { name: /Employee/ }));
    fireEvent.click(screen.getByRole("option", { name: /Bunty R/ }));
    expect(screen.queryByText(WARNING)).toBeNull();
    expect(screen.queryByRole("button", { name: "Go back" })).toBeNull();
  });

  it("Go back returns to the plain form with the values kept", async () => {
    await reachConfirm();
    fireEvent.click(screen.getByRole("button", { name: "Go back" }));
    expect(screen.queryByText(WARNING)).toBeNull();
    expect((amountBox() as HTMLInputElement).value).toBe("40000");
  });
});
