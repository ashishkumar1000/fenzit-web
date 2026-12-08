import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { routes } from "../app/routes";
import { writeSession } from "../services/session";
import {
  clearApiBase,
  installFetchMock,
  jsonResponse,
  restoreFetchMock,
  setRespond,
  useApiBase,
} from "../testing/fetchMock";

// The staff reports queue's one dead end: the read did not arrive. The card
// keeps its sentence and its retry, and draws the console's section scene
// beside them — the same pair the other console pages use.

beforeAll(() => {
  useApiBase();
});

afterAll(() => {
  clearApiBase();
});

beforeEach(() => {
  installFetchMock();
  setRespond(respondDefault);
});

afterEach(() => {
  restoreFetchMock();
  window.localStorage.clear();
  cleanup();
});

function respondDefault(url: string): Response {
  if (url.endsWith("/users/me")) {
    return jsonResponse({
      id: "u-staff",
      role: "platform_admin",
      name: "Ravi Staff",
      platformAdmin: true,
    });
  }
  if (url.includes("/admin/attachment-reports?status=open")) {
    return jsonResponse({ error_code: "INTERNAL_ERROR", message: "boom" }, 500);
  }
  return jsonResponse({});
}

function renderReports(): void {
  writeSession({ token: "tok-staff", name: "Ravi" });
  const router = createMemoryRouter(routes, { initialEntries: ["/admin/reports"] });
  render(<RouterProvider router={router} />);
}

describe("Reports: a failed read", () => {
  it("says what failed, keeps its retry, and draws the section scene", async () => {
    renderReports();

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("The report list could not load.");
    expect(screen.getByRole("button", { name: "Try Again" })).toBeEnabled();

    // The scene is decoration: no role, no text, nothing to announce.
    const card = alert.closest("section");
    if (card === null) throw new Error("the alert left its card");
    const art = card.querySelector("svg");
    expect(art).not.toBeNull();
    expect(art).toHaveAttribute("aria-hidden", "true");
    expect(art?.textContent).toBe("");
    expect(within(card).queryByRole("img")).toBeNull();
  });

  it("tries again in place, and a repeat failure keeps the card honest", async () => {
    renderReports();
    await screen.findByRole("alert");

    fireEvent.click(screen.getByRole("button", { name: "Try Again" }));
    // The revalidation lands; the read is still refused, so the same sentence
    // and an enabled retry stay (no false success, no dead end).
    const retry = await screen.findByRole("button", { name: "Try Again" });
    expect(retry).toBeEnabled();
    expect(screen.getByRole("alert")).toHaveTextContent("The report list could not load.");
  });
});
