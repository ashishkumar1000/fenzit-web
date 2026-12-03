import { describe, expect, it } from "bun:test";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { sentRequests, setRespond } from "../testing/fetchMock";
import {
  lastSent,
  payroll,
  payrollStandard,
  renderPayrollAt,
  setUpPayrollPageTests,
} from "../testing/payrollPageKit";

// "How a day's pay is worked out" (28-5 D6/D7): a real form with three radios
// and a Save button, never a save on change. The backend keeps the one setting
// and audits a real change; the console only sends the chosen value.

setUpPayrollPageTests();

function putCount(): number {
  return sentRequests().filter((r) => r.url.includes("/payroll/settings") && r.method === "PUT")
    .length;
}

describe("Payroll: the divisor card", () => {
  it("shows the three options as one group with the saved one checked", async () => {
    payroll.settings = { ...payroll.settings, divisorConvention: "fixed-30" };
    renderPayrollAt("/admin/company/payroll?tab=structures");

    const group = await screen.findByRole("group", {
      name: /Pick how a day.s pay is worked out/,
    });
    const radios = await screen.findAllByRole("radio");
    expect(radios.length).toBe(3);
    expect(screen.getByRole("radio", { name: "26 days (default)" })).not.toBeChecked();
    expect(screen.getByRole("radio", { name: "30 days" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "Actual days in the month" })).not.toBeChecked();
    expect(group).toContainElement(screen.getByRole("radio", { name: "30 days" }));
  });

  it("does not save when a radio changes — the Save button decides", async () => {
    renderPayrollAt("/admin/company/payroll?tab=structures");
    const radio = await screen.findByRole("radio", { name: "30 days" });

    fireEvent.click(radio);

    expect(radio).toBeChecked();
    expect(putCount()).toBe(0);
    expect(
      screen.queryByText("Saved. The next salary run for the open month uses this."),
    ).toBeNull();
  });

  it("saves the chosen value as the exact wire body and says so", async () => {
    // An honest fake: the PUT updates the one setting the next GET reads back,
    // so the checked radio and the saved note tell the same story.
    setRespond((url) => {
      if (url.includes("/payroll/settings") && lastMethod(url) === "PUT") {
        payroll.settings = { ...payroll.settings, divisorConvention: "fixed-30" };
      }
      return payrollStandard(url);
    });
    const router = renderPayrollAt("/admin/company/payroll?tab=structures");
    await screen.findByRole("radio", { name: "30 days" });

    fireEvent.click(screen.getByRole("radio", { name: "30 days" }));
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    await screen.findByText("Saved. The next salary run for the open month uses this.");
    const sent = lastSent("/payroll/settings", "PUT");
    expect(sent.body).toEqual({ divisorConvention: "fixed-30" });
    // The saved value is the new default; the server value was not copied into
    // local state, the card re-rendered from the follow-up read.
    await waitFor(() => {
      expect(screen.getByRole("radio", { name: "30 days" })).toBeChecked();
    });
    expect(router.state.location.search).toBe("?tab=structures");
  });

  it("shows the backend's refusal in the card and keeps the page usable", async () => {
    payroll.refusals = {
      "PUT /payroll/settings": {
        status: 409,
        body: {
          error_code: "PAYROLL_DIVISOR_CHANGED",
          message: "The wage divisor cannot change after this month has been calculated.",
        },
      },
    };
    renderPayrollAt("/admin/company/payroll?tab=structures");
    fireEvent.click(await screen.findByRole("radio", { name: "Actual days in the month" }));
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(
      await screen.findByText(
        "The wage divisor cannot change after this month has been calculated.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(screen.queryByText(/Saved\. The next salary run/)).toBeNull();
  });

  it("replaces the card with the retry line when its read fails, and leaves the rest of the tab", async () => {
    payroll.refusals = {
      "GET /payroll/settings": {
        status: 500,
        body: { error_code: "INTERNAL_ERROR", message: "boom" },
      },
    };
    renderPayrollAt("/admin/company/payroll?tab=structures");

    expect(
      await screen.findByText(/We could not load how a day’s pay is worked out/),
    ).toBeInTheDocument();
    // The structures below the card are their own reads and still work.
    expect(
      await screen.findByText(/Please select an employee to see their salary details/),
    ).toBeInTheDocument();
    expect(screen.queryByRole("radio")).toBeNull();
  });

  it("sends one save on a double click", async () => {
    // The button is disabled while the action runs (the forms guide's rule);
    // the first save holds here so the second click meets a disabled button.
    const held = new Promise<Response>(() => {});
    setRespond((url) => {
      if (url.includes("/payroll/settings") && lastMethod(url) === "PUT") return held;
      return payrollStandard(url);
    });
    renderPayrollAt("/admin/company/payroll?tab=structures");
    fireEvent.click(await screen.findByRole("radio", { name: "30 days" }));
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    const saving = await screen.findByRole("button", { name: "Saving…" });
    await waitFor(() => expect(saving).toBeDisabled());
    fireEvent.click(saving);

    expect(putCount()).toBe(1);
  });
});

/** The request's recorded method — the recorder pushes before responding. */
function lastMethod(url: string): string {
  const sent = sentRequests().filter((r) => r.url === url);
  return sent[sent.length - 1]?.method ?? "GET";
}
