import { afterAll, beforeAll, afterEach, beforeEach, describe, expect, it } from "bun:test";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import {
  clearApiBase,
  installFetchMock,
  jsonResponse,
  restoreFetchMock,
  sentTo,
  setRespond,
  useApiBase,
} from "../testing/fetchMock";
import contactStyles from "../features/landing/components/ContactForms.module.css";
import { routes } from "./router";

// The home route binds the call-back action directly — the early-access intent
// router is gone. This pins the wiring at the boundary the form actually uses:
// a submit at "/" must reach /api/v1/contact-requests as a call_back. A wrong
// or missing action binding fails here, not silently in production.

beforeAll(() => useApiBase());
afterAll(() => clearApiBase());

beforeEach(() => {
  installFetchMock();
  setRespond((url) =>
    url.endsWith("/api/v1/contact-requests")
      ? jsonResponse({ message: "Thanks. We will call you back within a day." }, 202)
      : jsonResponse([]),
  );
});

afterEach(() => {
  cleanup();
  restoreFetchMock();
});

function renderHome() {
  const router = createMemoryRouter(routes, { initialEntries: ["/"] });
  render(<RouterProvider router={router} />);
}

describe("the home route's call-back action", () => {
  it("says what the details are for and links the policy beside the form", async () => {
    renderHome();

    await screen.findByRole("button", { name: "Request a call back" });
    expect(
      screen.getByText(/We use these details only to contact you about Fenzit\./),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "privacy policy" })).toHaveAttribute(
      "href",
      "/privacy-policy",
    );
  });

  it("wraps the dial select and phone input in the focus-ring phone box", async () => {
    renderHome();

    const phone = await screen.findByLabelText("Phone number");
    const box = phone.parentElement;
    expect(box).not.toBeNull();
    expect((box?.className ?? "").split(/\s+/).filter(Boolean)).toContain(contactStyles.phoneBox);
    const dial = document.getElementById("contact-dial");
    expect(dial).not.toBeNull();
    expect(box?.contains(dial)).toBe(true);
  });

  it("sends a submitted call-back form to /api/v1/contact-requests as a call_back", async () => {
    renderHome();

    await screen.findByLabelText("Email address");
    fireEvent.change(screen.getByLabelText("Email address"), {
      target: { value: "owner@example.com" },
    });
    fireEvent.change(screen.getByLabelText("Phone number"), {
      target: { value: "98765 43210" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Request a call back" }));

    expect(
      await screen.findByText("Thanks. We will call you back within a day."),
    ).toBeInTheDocument();

    const [sent] = sentTo("/api/v1/contact-requests");
    expect(sent).toBeDefined();
    expect(sent.body).toMatchObject({
      kind: "call_back",
      email: "owner@example.com",
      phone: "+919876543210",
    });
  });

  it("shows the field error and sends nothing when both contact boxes stay empty", async () => {
    renderHome();

    await screen.findByRole("button", { name: "Request a call back" });
    fireEvent.click(screen.getByRole("button", { name: "Request a call back" }));

    expect(
      await screen.findByText("Add a phone number or an email address so we can reach you."),
    ).toBeInTheDocument();
    expect(sentTo("/api/v1/contact-requests")).toHaveLength(0);

    // The marked field carries the reason: focus lands on it and it is
    // described by the message, so a screen reader user hears why.
    const phone = document.getElementById("contact-phone");
    const described = phone?.getAttribute("aria-describedby") ?? "";
    expect(document.activeElement).toBe(phone);
    expect(described).toBe("call-back-error");
    expect(document.getElementById(described)?.textContent).toContain(
      "Add a phone number or an email address so we can reach you.",
    );
  });
});
