import { describe, expect, it } from "bun:test";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { jsonResponse, setRespond } from "../testing/fetchMock";
import {
  renderAt,
  row,
  standard,
  team,
  setUpEmployeesPageTests,
} from "../testing/employeesPageKit";

// The Employees page's actions: the invite dialog's send rules (boundaries on
// the name and phone) and the Download list file (encoding, formula safety,
// and the failure paths).

setUpEmployeesPageTests();

describe("Employees: the invite dialog's send rules", () => {
  async function openInvite(): Promise<{
    send: HTMLButtonElement;
    name: HTMLInputElement;
    phone: HTMLInputElement;
  }> {
    renderAt("/admin/company/employees");
    await screen.findByText("Asha V");
    fireEvent.click(screen.getByRole("button", { name: "Invite Employee" }));
    const dialog = document.querySelector("dialog") as HTMLDialogElement;
    const send = within(dialog).getByRole("button", {
      name: "Send Invitation",
    }) as HTMLButtonElement;
    const name = within(dialog).getByLabelText("Employee Name") as HTMLInputElement;
    const phone = within(dialog).getByLabelText("Phone Number") as HTMLInputElement;
    return { send, name, phone };
  }

  it("keeps Send off and says why when the name is empty", async () => {
    const { send, name, phone } = await openInvite();
    expect(send.disabled).toBe(true);
    expect(
      screen.getByText("Please enter the employee's name before sending the invitation."),
    ).toBeInTheDocument();
    fireEvent.change(phone, { target: { value: "9812345678" } });
    expect(send.disabled).toBe(true);
    fireEvent.change(name, { target: { value: "   " } });
    expect(send.disabled).toBe(true);
  });

  it.each([
    ["12345", true],
    ["123456", false],
    ["123456789012345", false],
  ])("phone of length %s: send disabled=%s", async (digits, disabled) => {
    const { send, name, phone } = await openInvite();
    fireEvent.change(name, { target: { value: "Meera" } });
    fireEvent.change(phone, { target: { value: digits } });
    expect(send.disabled).toBe(disabled);
  });

  it("strips letters from the phone and counts only the digits left", async () => {
    const { send, name, phone } = await openInvite();
    fireEvent.change(name, { target: { value: "Meera" } });
    fireEvent.change(phone, { target: { value: "98-00 ab" } });
    expect(phone.value).toBe("9800");
    expect(send.disabled).toBe(true);
    expect(
      screen.getByText("Please enter a valid phone number with 6 to 15 digits."),
    ).toBeInTheDocument();
  });

  it("locks the dialog while the invitation posts — Cancel and Esc cannot dismiss it", async () => {
    // Hold the invite's API call in the air so the fetcher stays busy.
    let release: (() => void) | null = null;
    setRespond((url) => {
      const parsed = new URL(url, "http://localhost");
      if (parsed.pathname.endsWith("/auth/invite")) {
        return new Promise<Response>((resolve) => {
          release = () =>
            resolve(
              jsonResponse({ invite_id: "inv-1", employee_code: "EMP-009", sms_status: "sent" }),
            );
        });
      }
      return standard(url);
    });
    renderAt("/admin/company/employees");
    await screen.findByText("Asha V");
    fireEvent.click(screen.getByRole("button", { name: "Invite Employee" }));
    const dialog = document.querySelector("dialog") as HTMLDialogElement;
    fireEvent.change(within(dialog).getByLabelText("Employee Name"), {
      target: { value: "Meera" },
    });
    fireEvent.change(within(dialog).getByLabelText("Phone Number"), {
      target: { value: "9812345678" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Send Invitation" }));

    expect(await within(dialog).findByText("Sending…")).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Cancel" })).toBeDisabled();
    // The dialog's cancel event (Esc) is held: it must not default.
    fireEvent(dialog, new Event("cancel", { cancelable: true }));
    expect(dialog.open).toBe(true);

    expect(release).not.toBeNull();
    release!();
    // The invitation lands, the lock releases, and the code comes back.
    expect(await within(dialog).findByText("Invitation Saved Successfully")).toBeInTheDocument();
    expect(within(dialog).getByText(/EMP-009/)).toBeInTheDocument();
  });
});

describe("Employees: Download list", () => {
  function captureBlobs(): Blob[] {
    const blobs: Blob[] = [];
    URL.createObjectURL = (blob: Blob | MediaSource) => {
      blobs.push(blob as Blob);
      return "blob:test";
    };
    URL.revokeObjectURL = () => {};
    return blobs;
  }

  it("writes a UTF-8 byte-order mark, the header, and escaped, formula-safe cells", async () => {
    const owner = row("u-1", '=HYPERLINK("x")', "company_admin", "active", false, false, "a@b.co");
    owner.isOwner = true;
    team.rows = [
      owner,
      row("u-2", 'Meera "Mee" K', "employee", "invited"),
      row("u-3", "Priya Admin", "company_admin", "active"),
    ];
    const blobs = captureBlobs();
    renderAt("/admin/company/employees");
    await screen.findByText('Meera "Mee" K');
    fireEvent.click(screen.getByRole("button", { name: "Download Employee List" }));
    await waitFor(() => expect(blobs.length).toBe(1));
    const text = await blobs[0].text();
    expect(text.charCodeAt(0)).toBe(0xfeff);
    const [header, first, second, third] = text.slice(1).split("\n");
    expect(header).toBe("Name,Email,Phone,Employee Code,Role,Status,Joined On");
    expect(first).toContain(`"'=HYPERLINK(""x"")"`);
    // 28-5 D10: the real owner reads Owner; a second admin still reads Admin.
    expect(first).toContain(`"Owner"`);
    expect(second).toContain(`"Meera ""Mee"" K"`);
    expect(second).toContain(`"Employee"`);
    expect(second).toContain(`"Invited"`);
    expect(second).toContain(`"Jan 01, 2026"`);
    expect(third).toContain(`"Admin"`);
    expect(third).not.toContain(`"Owner"`);
  });

  it("shows an error, not a silent no-op, when the team cannot be fetched", async () => {
    setRespond((url) => {
      const parsed = new URL(url, "http://localhost");
      if (parsed.pathname.endsWith("/members") && !parsed.pathname.endsWith("/page")) {
        return jsonResponse({}, 500);
      }
      return standard(url);
    });
    captureBlobs();
    renderAt("/admin/company/employees");
    await screen.findByText("Asha V");
    fireEvent.click(screen.getByRole("button", { name: "Download Employee List" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "We could not create the file. Please try again.",
    );
  });

  it("shows an error when the session is gone, instead of doing nothing", async () => {
    captureBlobs();
    renderAt("/admin/company/employees");
    await screen.findByText("Asha V");
    window.localStorage.clear();
    fireEvent.click(screen.getByRole("button", { name: "Download Employee List" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "We could not create the file. Please try again.",
    );
  });
});
