import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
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

// The Customers page's failed-load card: a dead list or profile keeps the
// tab strip, says what failed, and offers its retry — never a blank page.

beforeAll(() => useApiBase());
afterAll(() => clearApiBase());

beforeEach(() => {
  installFetchMock();
  setRespond(respondDefault);
});

afterEach(() => {
  restoreFetchMock();
  window.localStorage.clear();
  cleanup();
});

function owner(): Response {
  return jsonResponse({
    id: "u-own",
    role: "company_admin",
    name: "Beta Yela",
    platformAdmin: false,
    email: null,
    countryCode: "+91",
    phoneNumber: "9900000001",
    employeeCode: null,
    status: "active",
    tenant: { id: "tenant-1" },
  });
}

function respondDefault(url: string): Response {
  if (url.endsWith("/users/me")) return owner();
  if (url.includes("/customers/page")) {
    return jsonResponse({
      data: [],
      total: 0,
      page: 1,
      pageSize: 10,
      pages: 1,
      stats: { total: 0, new: 0, single: 0, repeat: 0 },
    });
  }
  if (url.includes("/country-codes")) return jsonResponse([]);
  return jsonResponse({});
}

function renderCustomers(entry = "/admin/company/customers"): void {
  writeSession({ token: "tok-1", name: "Beta" });
  const router = createMemoryRouter(routes, { initialEntries: [entry] });
  render(<RouterProvider router={router} />);
}

describe("AdminCustomersPage: failed loads", () => {
  it("keeps the tab strip on a dead customer list and offers Try Again", async () => {
    setRespond((url) =>
      url.includes("/customers/page") ? jsonResponse({}, 500) : respondDefault(url),
    );
    renderCustomers();
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("We could not load the customer list.");
    expect(screen.getByRole("button", { name: "Try Again" })).toBeEnabled();
    expect(screen.getByRole("link", { name: "All Customers" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Bulk Import" })).toBeInTheDocument();
    expect(screen.queryByText("Total Customers")).toBeNull();
  });

  it("recovers the customer list in place when Try Again succeeds", async () => {
    let fail = true;
    setRespond((url) => {
      if (url.includes("/customers/page")) {
        if (fail) return jsonResponse({}, 500);
        return jsonResponse({
          data: [
            {
              id: "c-1",
              name: "Sharma General Store",
              customerCode: "CST-001",
              countryCode: "+91",
              phoneNumber: "9900000001",
              address: null,
              city: null,
              jobCount: 0,
              lastJobDate: null,
            },
          ],
          total: 1,
          page: 1,
          pageSize: 10,
          pages: 1,
          stats: { total: 1, new: 1, single: 0, repeat: 0 },
        });
      }
      return respondDefault(url);
    });
    renderCustomers();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "We could not load the customer list.",
    );
    fail = false;
    const retry = screen.getByRole("button", { name: "Try Again" });
    fireEvent.click(retry);
    expect(await screen.findByText("Sharma General Store")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
