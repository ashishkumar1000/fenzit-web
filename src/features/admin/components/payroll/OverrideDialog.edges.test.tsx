import { describe, expect, it, beforeEach } from "bun:test";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { useState } from "react";
import type { MemberRow } from "../../companyApi";
import type { RunOverrideRowView } from "../../payrollRunApi";
import { getToastsSnapshot, resetToastsForTests } from "../../../../components/ui/toastStore";
import { member } from "../../../../testing/extrasKit";
import { OverrideControl, OverrideDialog } from "./OverrideDialog";

// The override dialog's edge paths: a failed selection lookup, the failed
// overrides list, a deleted employee row, a refused reset, a reset-all error
// without a sentence, a controlled close while open, and the busy Esc guard.

const ASHA = member("u-a", "Asha V");
const SAVED: RunOverrideRowView = {
  userId: "u-a",
  employeeName: "Asha V",
  employeeCode: "EMP-001",
  field: "pf_employee",
  amount: "12000.00",
  updatedAt: "2026-11-14T09:30:00Z",
};

function renderDialog(
  overrides: Parameters<typeof OverrideDialog>[0]["overrides"],
  options: {
    lookup?: "error" | "empty";
    action?: () => Promise<unknown>;
    members?: MemberRow[];
  } = {},
) {
  const action = options.action ?? (async () => ({ kind: "override-set", state: "done" }));
  const router = createMemoryRouter(
    [
      {
        path: "/",
        element: (
          <OverrideControl
            month="2026-11"
            members={options.members ?? [ASHA]}
            overrides={overrides}
          />
        ),
        action,
      },
      {
        path: "/admin/company/payroll/override",
        loader: async () =>
          options.lookup === "error" ? { state: "error" } : { state: "ok", override: null },
      },
    ],
    { initialEntries: ["/"] },
  );
  render(<RouterProvider router={router} />);
  fireEvent.click(screen.getByRole("button", { name: "Modify deductions" }));
  return screen.getByRole("dialog", { name: "Modify deductions" }) as HTMLElement;
}

function pickAsha(dialog: HTMLElement): void {
  fireEvent.click(within(dialog).getByRole("button", { name: "Employee" }));
  fireEvent.click(screen.getByRole("option", { name: /Asha V/ }));
}

beforeEach(() => {
  resetToastsForTests();
});

describe("OverrideDialog: failed reads and deleted employees", () => {
  it("says the saved amount could not be checked when the lookup resource errors", async () => {
    const dialog = renderDialog({ ok: true, data: [] }, { lookup: "error" });
    pickAsha(dialog);

    expect(await within(dialog).findByText("We could not check the saved amount.")).toBeTruthy();
  });

  it("shows the failed overrides list in place of rows", () => {
    const dialog = renderDialog({ ok: false });
    expect(
      within(dialog).getByText(
        "We could not load what has been changed this month. Close this box and try again.",
      ),
    ).toBeTruthy();
  });

  it("renders a deleted employee row without a code chip or a reset button", () => {
    const deleted = {
      userId: null,
      employeeName: "Former Person",
      employeeCode: null,
      field: "tds",
      amount: "100.00",
      updatedAt: "2026-11-14T09:30:00Z",
    } satisfies RunOverrideRowView;
    const dialog = renderDialog({ ok: true, data: [deleted, SAVED] });

    expect(within(dialog).getByText("Former Person")).toBeTruthy();
    expect(within(dialog).getByRole("button", { name: /for Asha V/ })).toBeTruthy();
    expect(within(dialog).queryByRole("button", { name: /for Former Person/ })).toBeNull();
  });
});

describe("OverrideDialog: refused resets and reset-all fallback", () => {
  it("shows a refused single reset inline beside its button", async () => {
    const dialog = renderDialog(
      { ok: true, data: [SAVED] },
      {
        action: async () => ({
          kind: "override-clear",
          state: "error",
          message: "Could not reset this amount.",
        }),
      },
    );
    const [reset] = within(dialog).getAllByRole("button", { name: /^Reset PF/ });
    fireEvent.click(reset!);
    const confirm = screen.getByRole("dialog", { name: /Reset PF \(employee\) for Asha V/ });
    fireEvent.click(within(confirm).getByRole("button", { name: "Yes, reset" }));

    expect(await within(dialog).findByText("Could not reset this amount.")).toBeTruthy();
  });

  it("toasts the fallback reset-all line when the refusal carries no message", async () => {
    const dialog = renderDialog(
      { ok: true, data: [SAVED] },
      { action: async () => ({ kind: "override-clear-all", state: "error" }) },
    );
    fireEvent.click(within(dialog).getByRole("button", { name: "Reset all" }));
    const confirm = screen.getByRole("dialog", { name: /Reset all changes/ });
    fireEvent.click(within(confirm).getByRole("button", { name: "Yes, reset all" }));

    await waitFor(() =>
      expect(
        getToastsSnapshot().some((toast) => toast.message === "We could not remove the changes."),
      ).toBe(true),
    );
  });
});

describe("OverrideDialog: controlled open and busy Esc guard", () => {
  it("closes the native dialog when the open prop flips false", () => {
    let setOpen!: (open: boolean) => void;
    function Harness() {
      const [open, update] = useState(true);
      setOpen = update;
      return (
        <OverrideDialog
          month="2026-11"
          members={[ASHA]}
          overrides={{ ok: true, data: [] }}
          open={open}
          onClose={() => {}}
        />
      );
    }
    const router = createMemoryRouter([{ path: "/", element: <Harness /> }], {
      initialEntries: ["/"],
    });
    render(<RouterProvider router={router} />);
    const dialog = document.querySelector("dialog") as HTMLDialogElement;
    expect(dialog.open).toBe(true);

    act(() => setOpen(false));
    expect(dialog.open).toBe(false);
  });

  it("blocks a native cancel while saving and releases when the save lands", async () => {
    let release!: (value: unknown) => void;
    const gate = new Promise((resolve) => {
      release = resolve;
    });
    const dialog = renderDialog(
      { ok: true, data: [] },
      {
        lookup: "empty",
        action: () => gate,
      },
    );
    pickAsha(dialog);
    const amount = within(dialog).getByLabelText("Amount per month");
    fireEvent.change(amount, { target: { value: "1500" } });
    fireEvent.click(within(dialog).getByRole("checkbox"));
    fireEvent.click(within(dialog).getByRole("button", { name: "Save changes" }));
    expect(await within(dialog).findByRole("button", { name: "Saving…" })).toBeDisabled();

    const cancel = new Event("cancel", { cancelable: true });
    fireEvent(dialog, cancel);
    expect(cancel.defaultPrevented).toBe(true);

    release({ kind: "override-set", state: "done" });
    await waitFor(() =>
      expect(within(dialog).getByRole("button", { name: "Save changes" })).toBeEnabled(),
    );
  });
});
