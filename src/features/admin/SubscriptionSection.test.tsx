import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { SubscriptionSection } from "./SubscriptionSection";
import { clearSession, writeSession } from "../../services/session";
import { getToastsSnapshot, resetToastsForTests } from "../../components/ui/toastStore";
import {
  clearApiBase,
  installFetchMock,
  jsonResponse,
  restoreFetchMock,
  sentRequests,
  setRespond,
  useApiBase,
} from "../../testing/fetchMock";

// The staff subscription-date card's failure paths: a missing session refuses
// to send and tells the reader to sign in again; a server refusal shows the
// mapped inline message and also raises the failure toast, with no success
// line.

beforeAll(() => useApiBase());
afterAll(() => clearApiBase());

beforeEach(() => {
  installFetchMock();
  resetToastsForTests();
});

afterEach(() => {
  restoreFetchMock();
  clearSession();
  resetToastsForTests();
  window.localStorage.clear();
  cleanup();
});

function renderSection(): void {
  const router = createMemoryRouter(
    [
      {
        path: "/",
        element: <SubscriptionSection companyId="tenant-1" validityUntil={null} />,
      },
    ],
    { initialEntries: ["/"] },
  );
  render(<RouterProvider router={router} />);
}

function setDate(value: string): void {
  fireEvent.change(screen.getByLabelText("Subscription End Date (India Time)"), {
    target: { value },
  });
}

describe("SubscriptionSection: failed saves", () => {
  it("refuses to save without a session and names the recovery", async () => {
    renderSection();
    expect(screen.getByText("Change the date to save the new expiry date.")).toBeInTheDocument();
    setDate("2026-12-31");
    expect(
      screen.getByText("The subscription will remain active until the end of the selected date."),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Save Date" }));
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(
      "Your session has ended. Please sign in again to save the changes.",
    );
    expect(sentRequests()).toHaveLength(0);
  });

  it("shows the mapped refusal inline, raises an error toast, and keeps Saved hidden", async () => {
    writeSession({ token: "tok-staff", name: "Gita" });
    setRespond(() => jsonResponse({ error_code: "INTERNAL_ERROR", message: "boom" }, 500));
    renderSection();
    setDate("2026-12-31");
    fireEvent.click(screen.getByRole("button", { name: "Save Date" }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Something went wrong. Please try again in a few moments.");
    expect(screen.queryByText("Saved Successfully.")).toBeNull();
    expect(screen.getByRole("button", { name: "Save Date" })).toBeEnabled();
    await waitFor(() =>
      expect(getToastsSnapshot().some((toast) => toast.tone === "error")).toBe(true),
    );
    const sent = sentRequests().at(-1);
    expect(sent?.method).toBe("PUT");
    expect(sent?.url).toContain("/api/v1/admin/tenants/tenant-1/validity");
    expect(sent?.body).toEqual({ validUntil: "2026-12-31T23:59:59+05:30" });
  });
});
