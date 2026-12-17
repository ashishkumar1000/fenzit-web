import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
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

// The demo form asks for a name, company, phone and email. It must say at the
// point of collection what those details are for and link the policy. The page
// also has to keep the shipped layout: the agenda, the call option, the card.

beforeAll(() => useApiBase());
afterAll(() => clearApiBase());

beforeEach(() => {
  installFetchMock();
  setRespond((url) =>
    url.includes("country-codes")
      ? jsonResponse([])
      : jsonResponse({ message: "Thanks. We will be in touch." }, 202),
  );
});

afterEach(() => {
  cleanup();
  restoreFetchMock();
});

describe("the book-demo page", () => {
  it("says what the details are for and links the privacy policy beside the form", async () => {
    const router = createMemoryRouter(routes, { initialEntries: ["/book-demo"] });
    render(<RouterProvider router={router} />);

    expect(await screen.findByLabelText(/Your name/)).toBeInTheDocument();
    const notice = screen.getByText(/We use these details only to contact you about Fenzit\./);
    // The finding asks for the notice at the point of collection: under the submit button,
    // not somewhere else on the page.
    const submit = screen.getByRole("button", { name: "Book a demo" });
    expect(submit.compareDocumentPosition(notice) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByRole("link", { name: "privacy policy" })).toHaveAttribute(
      "href",
      "/privacy-policy",
    );
  });

  it("puts the form card, the agenda and the phone option on the page", async () => {
    const router = createMemoryRouter(routes, { initialEntries: ["/book-demo"] });
    render(<RouterProvider router={router} />);

    expect(
      await screen.findByRole("heading", { level: 1, name: "Book a demo" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: "Your details" })).toBeInTheDocument();
    expect(screen.getByText("We reply within one working day.")).toBeInTheDocument();

    const agenda = screen.getByRole("heading", {
      level: 2,
      name: "In 30 minutes, we will show you",
    }).parentElement;
    for (const line of [
      "Jobs, dispatch and proof of work",
      "Attendance check-ins with location",
      "Leave requests and approvals",
      "Reports your office actually uses",
    ]) {
      expect(within(agenda as HTMLElement).getByText(line)).toBeInTheDocument();
    }

    // The page's own call option, not the header strip's copy of the number.
    // It is a non-landmark group inside main, not a nested complementary landmark.
    const call = screen.getByRole("group", { name: "Prefer to talk now?" });
    expect(within(call).getByRole("link")).toHaveAttribute("href", "tel:+919279230451");
    expect(screen.queryByRole("complementary")).toBeNull();
    expect(document.querySelector("main aside")).toBeNull();
  });

  it("binds the card form and phone box classes around the contact fields", async () => {
    const router = createMemoryRouter(routes, { initialEntries: ["/book-demo"] });
    render(<RouterProvider router={router} />);

    const phone = await screen.findByLabelText("Phone number");
    const form = phone.closest("form");
    expect(form).not.toBeNull();
    expect((form?.className ?? "").split(/\s+/).filter(Boolean)).toContain(contactStyles.cardForm);
    const box = phone.parentElement;
    expect(box).not.toBeNull();
    expect((box?.className ?? "").split(/\s+/).filter(Boolean)).toContain(contactStyles.phoneBox);
    const dial = document.getElementById("contact-dial");
    expect(dial).not.toBeNull();
    expect(box?.contains(dial)).toBe(true);
  });

  it("posts a submitted form as a demo request, then thanks the visitor", async () => {
    const router = createMemoryRouter(routes, { initialEntries: ["/book-demo"] });
    render(<RouterProvider router={router} />);

    fireEvent.change(await screen.findByLabelText(/Your name/), {
      target: { value: "Ravi Kumar" },
    });
    fireEvent.change(screen.getByLabelText("Email address"), {
      target: { value: "ravi@example.com" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Book a demo" }));

    expect(await screen.findByText("Thanks. We will be in touch.")).toBeInTheDocument();

    const [sent] = sentTo("/api/v1/contact-requests");
    expect(sent).toBeDefined();
    expect(sent.body).toMatchObject({
      kind: "demo",
      name: "Ravi Kumar",
      email: "ravi@example.com",
    });
  });
});
