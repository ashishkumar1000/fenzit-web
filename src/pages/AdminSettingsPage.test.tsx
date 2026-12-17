import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { routes } from "../app/routes";
import { clearSession, writeSession } from "../services/session";
import {
  clearApiBase,
  installFetchMock,
  jsonResponse,
  restoreFetchMock,
  setRespond,
  useApiBase,
} from "../testing/fetchMock";
import { AdminSettingsPage } from "./AdminSettingsPage";

// The Settings page's three faces: the real content (with the console's
// breadcrumb), a 404 from an older backend (a missing feature, not a lost
// connection), and any other failure (offline/5xx). The two failure copies
// must stay distinct — that is the point of the reason the loader carries.
// Both failure cards carry the same decorative sketch, which screen readers
// must skip and which must never push Try again out of reach.

beforeAll(() => {
  useApiBase();
});

afterAll(() => {
  clearApiBase();
});

beforeEach(() => {
  installFetchMock();
  writeSession({ token: "t-settings", name: "Probe Owner" });
  settingsAnswer = () => jsonResponse(settingsPayload());
  setRespond(respondDefault);
});

afterEach(() => {
  restoreFetchMock();
  clearSession();
  window.localStorage.clear();
});

function settingsPayload(): Record<string, unknown> {
  return {
    modules: [
      {
        key: "apply_leave",
        label: "Apply for leave",
        description: "Their Apply for leave entry disappears.",
        defaultEnabled: true,
        companyEnabled: true,
        overrideCount: 0,
      },
      {
        key: "payslips",
        label: "Payslips",
        description: "Their Payslips row disappears.",
        defaultEnabled: true,
        companyEnabled: true,
        overrideCount: 0,
      },
    ],
    managersWithReports: [],
  };
}

let settingsAnswer: (url: string) => Response = () => jsonResponse(settingsPayload());

function respondDefault(url: string): Response {
  if (url.endsWith("/users/me")) {
    return jsonResponse({
      id: "11111111-1111-4111-8111-111111111111",
      role: "company_admin",
      name: "Probe Owner",
      platformAdmin: false,
    });
  }
  if (url.includes("/app-modules/settings")) return settingsAnswer(url);
  return jsonResponse({ data: [], nextCursor: null, hasMore: false });
}

function renderSettings(): void {
  const router = createMemoryRouter(routes, { initialEntries: ["/admin/settings"] });
  render(<RouterProvider router={router} />);
}

// The failure card's sketch is decorative, so it is found by selector rather
// than by role, and every failure reason must keep it out of the alert's text.
async function findCardArt(): Promise<SVGElement> {
  const alert = await screen.findByRole("alert");
  const art = alert.querySelector("svg");
  expect(art).not.toBeNull();
  expect(art?.getAttribute("aria-hidden")).toBe("true");
  expect(art?.getAttribute("focusable")).toBe("false");
  expect(art?.textContent).toBe("");
  return art as SVGElement;
}

describe("AdminSettingsPage", () => {
  it("shows the console breadcrumb above the title", async () => {
    renderSettings();

    const crumb = await screen.findByRole("navigation", { name: "Breadcrumb" });
    expect(crumb).toHaveTextContent("Console");
    expect(crumb).toHaveTextContent("Settings");
    expect(screen.getByRole("heading", { name: "Settings" })).toBeInTheDocument();
  });

  it("words a 404 as a missing feature, not a lost connection", async () => {
    settingsAnswer = () =>
      jsonResponse(
        { statusCode: 404, error_code: "RESOURCE_NOT_FOUND", message: "Cannot GET" },
        404,
      );
    renderSettings();

    expect(
      await screen.findByText(/These settings are not available on the server yet/i),
    ).toBeInTheDocument();
    expect(screen.queryByText(/could not connect to the server/i)).not.toBeInTheDocument();
  });

  it("keeps the network wording for any other failure", async () => {
    settingsAnswer = () =>
      jsonResponse({ statusCode: 500, error_code: "INTERNAL_SERVER_ERROR", message: "x" }, 500);
    renderSettings();

    expect(await screen.findByText(/We could not connect to the server/i)).toBeInTheDocument();
    expect(screen.queryByText(/not available on the server yet/i)).not.toBeInTheDocument();
  });

  it("hides the illustration from screen readers when the feature is missing", async () => {
    settingsAnswer = () =>
      jsonResponse(
        { statusCode: 404, error_code: "RESOURCE_NOT_FOUND", message: "Cannot GET" },
        404,
      );
    renderSettings();

    const art = await findCardArt();
    // Nothing in the art may be read out as a name or description.
    expect(art.querySelector("title")).toBeNull();
    expect(art.querySelector("desc")).toBeNull();
    // The illustration must not displace the recovery: retry stays the action.
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  });

  it("hides the illustration from screen readers when the server is unreachable", async () => {
    settingsAnswer = () =>
      jsonResponse({ statusCode: 500, error_code: "INTERNAL_SERVER_ERROR", message: "x" }, 500);
    renderSettings();

    await findCardArt();
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  });

  it("recovers when Try again reaches a working server", async () => {
    settingsAnswer = () =>
      jsonResponse({ statusCode: 500, error_code: "INTERNAL_SERVER_ERROR", message: "x" }, 500);
    renderSettings();

    const retry = await screen.findByRole("button", { name: "Try again" });

    settingsAnswer = () => jsonResponse(settingsPayload());
    fireEvent.click(retry);

    await waitFor(() => expect(screen.getByText("Apply for leave")).toBeInTheDocument());
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("renders the failure card without a tab strip when the role is not known yet", async () => {
    const router = createMemoryRouter(
      [
        {
          path: "/admin/settings",
          element: <AdminSettingsPage />,
          loader: () => ({ state: "failed", reason: "offline" }),
          HydrateFallback: () => null,
        },
      ],
      { initialEntries: ["/admin/settings"] },
    );
    render(<RouterProvider router={router} />);

    expect(await screen.findByRole("alert")).toHaveTextContent("We could not load these settings.");
    expect(screen.queryByRole("navigation", { name: "Page sections" })).toBeNull();
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  });
});

describe("AdminSettingsPage: profile tab and exception sheet", () => {
  it("opens the Profile tab with its own lede and no sheet", async () => {
    setRespond((url) => {
      if (url.endsWith("/users/me")) {
        return jsonResponse({
          id: "11111111-1111-4111-8111-111111111111",
          role: "company_admin",
          name: "Probe Owner",
          email: "probe@example.com",
          status: "active",
          countryCode: "+91",
          phoneNumber: "9876543210",
          platformAdmin: false,
        });
      }
      if (url.endsWith("/business-types")) {
        return jsonResponse({ businessTypes: [{ code: "electrical", label: "Electrical" }] });
      }
      return jsonResponse({ data: [], nextCursor: null, hasMore: false });
    });
    const router = createMemoryRouter(routes, {
      initialEntries: ["/admin/settings?tab=profile"],
    });
    render(<RouterProvider router={router} />);

    expect(
      await screen.findByText("Your details, and how your team sees you."),
    ).toBeInTheDocument();
    expect(screen.getByText("Your details")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Profile" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Employee app" })).toHaveAttribute(
      "href",
      "/admin/settings",
    );
    expect(screen.queryByText("Settings for everyone")).toBeNull();
  });

  it("opens the exception sheet from the address and closes back to the tab", async () => {
    setRespond((url) => {
      if (url.endsWith("/users/me")) {
        return jsonResponse({
          id: "11111111-1111-4111-8111-111111111111",
          role: "company_admin",
          name: "Probe Owner",
          platformAdmin: false,
        });
      }
      if (url.includes("/app-modules/members")) {
        return jsonResponse({
          rows: [
            {
              membershipId: "m-1",
              userId: "u-a",
              name: "Meena Kulkarni",
              employeeCode: "EMP-002",
              status: "active",
              overrides: { payslips: true },
              effective: {},
            },
          ],
          total: 1,
          page: 1,
          pageSize: 20,
        });
      }
      if (url.includes("/app-modules/settings")) return settingsAnswer(url);
      return jsonResponse({ data: [], nextCursor: null, hasMore: false });
    });
    const router = createMemoryRouter(routes, {
      initialEntries: ["/admin/settings?tab=employee-app&component=payslips"],
    });
    render(<RouterProvider router={router} />);

    expect(
      await screen.findByRole("dialog", { name: "People with their own setting — Payslips" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Meena Kulkarni")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(router.state.location.search).toBe("");
    expect(screen.getByText("Apply for leave")).toBeInTheDocument();
  });

  it("does not open a sheet when the component is absent from the settings payload", async () => {
    setRespond((url) => {
      if (url.endsWith("/users/me")) {
        return jsonResponse({
          id: "11111111-1111-4111-8111-111111111111",
          role: "company_admin",
          name: "Probe Owner",
          platformAdmin: false,
        });
      }
      if (url.includes("/app-modules/members")) {
        return jsonResponse({ rows: [], total: 0, page: 1, pageSize: 20 });
      }
      if (url.includes("/app-modules/settings")) return settingsAnswer(url);
      return jsonResponse({ data: [], nextCursor: null, hasMore: false });
    });
    const router = createMemoryRouter(routes, {
      initialEntries: ["/admin/settings?tab=employee-app&component=create_jobs"],
    });
    render(<RouterProvider router={router} />);

    expect(await screen.findByText("Apply for leave")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
