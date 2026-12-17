import { describe, expect, it } from "bun:test";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import {
  lastSent,
  payroll,
  renderPayrollAt,
  setUpPayrollPageTests,
} from "../testing/payrollPageKit";

// The employment form's remaining interaction contract on the profile dialog:
// the four-section rail wraps with ArrowLeft/ArrowUp and jumps with Home/End,
// Esc on the host dialog opens the discard prompt only while edits are
// pending, the bank section edits IFSC uppercased, and a save that 404s flips
// the whole form to its "not on the team" state with a working Close.

setUpPayrollPageTests();

async function openDialog(): Promise<void> {
  renderPayrollAt("/admin/company/employees/u-a");
  await screen.findByRole("heading", { name: "Asha V" });
  fireEvent.click(screen.getByRole("button", { name: "Complete Employee Details" }));
  await screen.findByRole("tab", { name: /^Job/ });
  fireEvent.click(screen.getByRole("tab", { name: /^Job/ }));
}

const selectedTab = () =>
  screen.getAllByRole("tab").find((tab) => tab.getAttribute("aria-selected") === "true");

describe("Employees: employment form keyboard and dialog semantics", () => {
  it("wraps backwards and jumps with Home and End on the section rail", async () => {
    await openDialog();
    const job = screen.getByRole("tab", { name: /^Job/ });
    job.focus();

    fireEvent.keyDown(job, { key: "ArrowLeft" });
    expect(selectedTab()?.getAttribute("aria-selected")).toBe("true");
    expect(selectedTab()?.textContent).toContain("Bank");

    fireEvent.keyDown(selectedTab()!, { key: "ArrowDown" });
    expect(selectedTab()?.textContent).toContain("Job");

    fireEvent.keyDown(selectedTab()!, { key: "End" });
    expect(selectedTab()?.textContent).toContain("Bank");

    fireEvent.keyDown(selectedTab()!, { key: "ArrowUp" });
    expect(selectedTab()?.textContent).toContain("Govt IDs");

    fireEvent.keyDown(selectedTab()!, { key: "Home" });
    expect(selectedTab()?.textContent).toContain("Job");
  });

  it("blocks a native dialog cancel only while edits are pending and returns focus after Keep editing", async () => {
    await openDialog();
    const dialog = screen.getByRole("dialog");

    const clean = new Event("cancel", { cancelable: true });
    fireEvent(dialog, clean);
    expect(clean.defaultPrevented).toBe(false);
    expect(screen.queryByText("Discard your changes?")).toBeNull();

    fireEvent.change(screen.getByLabelText("Designation"), {
      target: { value: "Field manager" },
    });
    const dirty = new Event("cancel", { cancelable: true });
    fireEvent(dialog, dirty);
    expect(dirty.defaultPrevented).toBe(true);
    expect(screen.getByText("Discard your changes?")).toBeTruthy();

    const keep = screen.getByRole("button", { name: "Keep editing" });
    await waitFor(() => expect(document.activeElement).toBe(keep));
    fireEvent.click(keep);
    await waitFor(() =>
      expect(document.activeElement).toBe(within(dialog).getByRole("button", { name: "Cancel" })),
    );
  });

  it("edits the bank fields, uppercases IFSC, and saves the touched keys", async () => {
    await openDialog();
    fireEvent.click(screen.getByRole("tab", { name: /^Bank/ }));
    fireEvent.change(screen.getByLabelText("Account number"), {
      target: { value: "123456789" },
    });
    fireEvent.change(screen.getByLabelText("IFSC"), {
      target: { value: "hdfc0001234" },
    });
    fireEvent.change(screen.getByLabelText("Bank name"), {
      target: { value: "HDFC Bank" },
    });
    expect((screen.getByLabelText("IFSC") as HTMLInputElement).value).toBe("HDFC0001234");

    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Save" }));
    await screen.findByText(/Saved\. The profile now shows/);
    expect(lastSent("/members/u-a/employment", "PATCH").body).toEqual({
      bankAccountNumber: "123456789",
      ifscCode: "HDFC0001234",
      bankName: "HDFC Bank",
    });
  });

  it("flips to the not-on-the-team state when the save 404s and closes from there", async () => {
    payroll.refusals = {
      "PATCH /employment": { status: 404, body: { error_code: "RESOURCE_NOT_FOUND" } },
    };
    await openDialog();
    fireEvent.change(screen.getByLabelText("Designation"), { target: { value: "Gone" } });
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Save" }));

    const alert = await screen.findByText("This person is not on the team any more.");
    expect(alert.getAttribute("role")).toBe("alert");
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("shows the load-failed copy in the dialog when the employment read is a 500", async () => {
    payroll.employment = {};
    payroll.refusals = {
      "GET /employment": { status: 500, body: { error_code: "INTERNAL_ERROR" } },
    };
    renderPayrollAt("/admin/company/employees/u-a");
    await screen.findByRole("heading", { name: "Asha V" });
    fireEvent.click(screen.getByRole("button", { name: "Open Anyway" }));

    expect(
      await screen.findByText("The details could not load. Close this and try again."),
    ).toBeTruthy();
  });
});
