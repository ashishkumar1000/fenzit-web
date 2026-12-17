import { describe, expect, it } from "bun:test";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { jsonResponse, sentRequests, setRespond } from "../testing/fetchMock";
import { renderAt, setUpEmployeesPageTests, standard } from "../testing/employeesPageKit";

// The invite dialog's reporting-manager picker: when the whole-roster read
// failed, its Try Again revalidates the page's loader so the owner can pick a
// manager without closing the dialog.

setUpEmployeesPageTests();

function memberCalls(): number {
  return sentRequests().filter((r) => r.url.endsWith("/members")).length;
}

describe("Employees: the invite dialog's manager directory retry", () => {
  it("revalidates the directory from the picker's Try Again", async () => {
    let failDirectory = true;
    setRespond((url) => {
      if (url.endsWith("/members") && failDirectory) {
        failDirectory = false;
        return jsonResponse({}, 500);
      }
      return standard(url);
    });
    renderAt("/admin/company/employees");
    await screen.findByText("Asha V");
    fireEvent.click(screen.getByRole("button", { name: "Invite Employee" }));
    fireEvent.click(await screen.findByRole("button", { name: "The company owner" }));
    expect(await screen.findByText("We could not load your team. Try again.")).toBeInTheDocument();

    const before = memberCalls();
    fireEvent.click(screen.getByRole("button", { name: "Try Again" }));
    await waitFor(() => expect(memberCalls()).toBeGreaterThan(before));
    // The recovered roster reaches the picker.
    const dialog = screen.getByRole("dialog", { name: "Invite Employee" });
    expect(await within(dialog).findByText("Asha V")).toBeInTheDocument();
  });
});
