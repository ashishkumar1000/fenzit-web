import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { cleanup, render, screen, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { routes } from "../app/routes";
import { writeSession } from "../services/session";
import { resetToastsForTests } from "../components/ui/toastStore";
import {
  clearApiBase,
  installFetchMock,
  jsonResponse,
  restoreFetchMock,
  setRespond,
  useApiBase,
} from "../testing/fetchMock";

// The staff Account page's lookup-failure state. It shares one notice with
// Inspect: the same heading, the same recovery line, no retry of its own —
// the search form above is the way back. The drawing beside it is decoration.

beforeAll(() => {
  useApiBase();
});

afterAll(() => {
  clearApiBase();
});

beforeEach(() => {
  installFetchMock();
  setRespond(respondDefault);
  resetToastsForTests();
});

function respondDefault(url: string): Response {
  if (url.endsWith("/users/me")) {
    return jsonResponse({
      id: "u-staff",
      role: null,
      name: "Gita Menon",
      platformAdmin: true,
      email: "gita@example.com",
      countryCode: "+91",
      phoneNumber: "9100000001",
      employeeCode: null,
      status: "active",
    });
  }
  if (url.includes("/admin/users/lookup")) return jsonResponse(dashboardFailure(), 500);
  // The dial-code select: an empty list degrades to the India fallback.
  if (url.includes("/country-codes")) return jsonResponse([]);
  throw new TypeError(`offline in tests: ${url}`);
}

function dashboardFailure(): Record<string, unknown> {
  return { error_code: "internal_error", message: "Something went wrong" };
}

afterEach(() => {
  restoreFetchMock();
  window.localStorage.clear();
  window.sessionStorage.clear();
  cleanup();
  resetToastsForTests();
});

function renderAccount(): void {
  const router = createMemoryRouter(routes, {
    initialEntries: ["/admin/account?number=9876543210"],
  });
  render(<RouterProvider router={router} />);
}

describe("AdminAccountPage: the lookup-failed notice", () => {
  it("says the lookup failed, names the recovery, and offers no retry of its own", async () => {
    writeSession({ token: "tok-1", name: "Gita" });
    renderAccount();
    const alert = await screen.findByRole("alert");
    expect(within(alert).getByText("The lookup failed")).toBeTruthy();
    expect(within(alert).getByText("The lookup did not go through. Search again.")).toBeTruthy();
    expect(within(alert).queryByRole("button")).toBeNull();
  });

  it("hides the drawing from assistive technology — the sentence is the information", async () => {
    writeSession({ token: "tok-1", name: "Gita" });
    renderAccount();
    const alert = await screen.findByRole("alert");
    const art = alert.querySelector("svg");
    expect(art).not.toBeNull();
    expect(art?.getAttribute("aria-hidden")).toBe("true");
    expect(art?.getAttribute("focusable")).toBe("false");
    // No stray image role: nothing announces the picture.
    expect(screen.queryByRole("img")).toBeNull();
  });
});
