import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { render, screen } from "@testing-library/react";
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

// The Settings page's three faces: the real content (with the console's
// breadcrumb), a 404 from an older backend (a missing feature, not a lost
// connection), and any other failure (offline/5xx). The two failure copies
// must stay distinct — that is the point of the reason the loader carries.

beforeAll(() => {
  useApiBase();
});

afterAll(() => {
  clearApiBase();
});

beforeEach(() => {
  installFetchMock();
  writeSession({ token: "t-settings", name: "Probe Owner" });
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
});
