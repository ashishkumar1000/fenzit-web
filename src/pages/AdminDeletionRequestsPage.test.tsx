import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { routes } from "../app/routes";
import { writeSession } from "../services/session";
import {
  clearApiBase,
  installFetchMock,
  jsonResponse,
  restoreFetchMock,
  sentRequests,
  setRespond,
  useApiBase,
} from "../testing/fetchMock";

// The staff deletion queue: a request can be resolved once, so the page asks
// before it resolves. This file pins the ask — a first press only shows the
// consequence, and only the confirm reaches the wire.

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
  if (url.includes("/admin/account-deletion-requests?status=open")) {
    return jsonResponse([
      {
        id: "dr-1",
        name: "Asha Rao",
        phoneNumber: "9876543210",
        countryCode: "+91",
        source: "app",
        requestedAt: "2026-11-19T10:00:00+05:30",
      },
    ]);
  }
  if (url.includes("/admin/account-deletion-requests/dr-1/resolve")) {
    return jsonResponse({ requestId: "dr-1", action: "complete", resolvedAt: "2026-11-30" });
  }
  return jsonResponse({});
}

function renderQueue(): void {
  writeSession({ token: "tok-staff", name: "Ravi" });
  const router = createMemoryRouter(routes, { initialEntries: ["/admin/deletion-requests"] });
  render(<RouterProvider router={router} />);
}

describe("Deletion requests: resolving is final, so it asks first", () => {
  it("heads the page h1 then its list card at h2, never skipping a level", async () => {
    renderQueue();
    const h1 = await screen.findByRole("heading", { level: 1, name: "Delete requests" });
    expect(h1.textContent).toBe("Delete requests");
    expect(
      await screen.findByRole("heading", { level: 2, name: "Deletion requests" }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole("heading").map((h) => Number(h.tagName.slice(1)))).toEqual([1, 2]);
  });

  it("shows the consequence on the first press and posts nothing", async () => {
    renderQueue();
    const mark = await screen.findByRole("button", { name: /Mark request from Asha Rao as done/ });
    fireEvent.click(mark);
    expect(screen.getByText(/cannot be changed/)).toBeInTheDocument();
    expect(sentRequests().some((r) => r.url.includes("/resolve") && r.method === "POST")).toBe(
      false,
    );
    // The confirm carries the row's own id and the chosen action.
    fireEvent.click(screen.getByRole("button", { name: /Yes, mark it done/ }));
    await waitFor(() => {
      const posted = sentRequests().filter((r) => r.url.includes("/resolve"));
      expect(posted).toHaveLength(1);
      expect(posted[0].body).toEqual({ action: "complete" });
    });
  });

  it("keeps the request open when the confirm is declined", async () => {
    renderQueue();
    fireEvent.click(await screen.findByRole("button", { name: /Reject request from Asha Rao/ }));
    fireEvent.click(screen.getByRole("button", { name: /Keep it open/ }));
    expect(
      await screen.findByRole("button", { name: /Reject request from Asha Rao/ }),
    ).toBeTruthy();
    expect(sentRequests().some((r) => r.url.includes("/resolve"))).toBe(false);
  });
});

describe("Deletion requests: a failed read", () => {
  it("keeps its sentence and retry, and draws the section scene", async () => {
    setRespond((url) => {
      if (url.includes("/admin/account-deletion-requests?status=open")) {
        return jsonResponse({ error_code: "INTERNAL_ERROR", message: "boom" }, 500);
      }
      return respondDefault(url);
    });
    renderQueue();

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("The request list could not load.");
    expect(screen.getByRole("button", { name: "Try again" })).toBeEnabled();

    const card = alert.closest("section");
    if (card === null) throw new Error("the alert left its card");
    const art = card.querySelector("svg");
    expect(art).not.toBeNull();
    expect(art).toHaveAttribute("aria-hidden", "true");
    expect(art?.textContent).toBe("");
  });
});
