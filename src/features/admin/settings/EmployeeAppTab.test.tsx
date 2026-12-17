import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import {
  clearApiBase,
  installFetchMock,
  jsonResponse,
  restoreFetchMock,
  sentRequests,
  setRespond,
  useApiBase,
} from "../../../testing/fetchMock";
import { clearSession, writeSession } from "../../../services/session";
import { resetIdentityCacheForTests } from "../identityCache";
import { EmployeeAppTab } from "./EmployeeAppTab";
import { adminSettingsAction } from "./settingsLoaders";
import type { AppModuleSettingRow, AppModuleSettings } from "./settingsApi";

// happy-dom has no modal dialog stack; the component only needs showModal to exist.
const originalShowModal = HTMLDialogElement.prototype.showModal;

function row(overrides: Partial<AppModuleSettingRow> = {}): AppModuleSettingRow {
  return {
    key: "payslips",
    label: "Payslips",
    description: "Their Payslips row disappears.",
    defaultEnabled: true,
    companyEnabled: true,
    overrideCount: 0,
    ...overrides,
  };
}

function settings(overrides: Partial<AppModuleSettings> = {}): AppModuleSettings {
  return {
    modules: [
      row(),
      row({
        key: "your_team",
        label: "Your team",
        description: "Their team page disappears.",
        companyEnabled: false,
      }),
    ],
    managersWithReports: [{ userId: "u-mgr", name: "Arjun Rao", directReports: 3 }],
    ...overrides,
  };
}

function renderTab(data: AppModuleSettings = settings()) {
  const router = createMemoryRouter(
    [
      {
        path: "/admin/settings",
        element: <EmployeeAppTab settings={data} />,
        action: adminSettingsAction,
      },
    ],
    { initialEntries: ["/admin/settings"] },
  );
  render(<RouterProvider router={router} />);
}

function owner(): Response {
  return jsonResponse({ id: "u-own", role: "company_admin", name: "Ravi", platformAdmin: false });
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

beforeAll(() => {
  useApiBase();
  HTMLDialogElement.prototype.showModal = function showModal() {
    this.setAttribute("open", "");
  };
});
afterAll(() => {
  clearApiBase();
  HTMLDialogElement.prototype.showModal = originalShowModal;
});
beforeEach(() => {
  installFetchMock();
  resetIdentityCacheForTests();
  writeSession({ token: "tok-owner", name: "Ravi" });
  setRespond((url) => (url.endsWith("/users/me") ? owner() : jsonResponse({})));
});
afterEach(() => {
  restoreFetchMock();
  clearSession();
  window.localStorage.clear();
});

describe("EmployeeAppTab: company switches and exceptions summary", () => {
  it("renders each module row, its Manage link and the empty exceptions message", () => {
    renderTab();

    expect(screen.getByRole("heading", { name: "Settings for everyone" })).toBeInTheDocument();
    expect(screen.getByText("Payslips")).toBeInTheDocument();
    expect(screen.getByText("Their Payslips row disappears.")).toBeInTheDocument();
    // Each of the two rows says no one has a separate setting.
    expect(screen.getAllByText("No one has a separate setting")).toHaveLength(2);
    const manage = screen.getAllByRole("link", { name: "Manage" });
    expect(manage.map((link) => link.getAttribute("href"))).toEqual([
      "/admin/settings?tab=employee-app&component=payslips",
      "/admin/settings?tab=employee-app&component=your_team",
    ]);
    expect(
      screen.getByText("Everyone follows the company settings. No one has a separate setting."),
    ).toBeInTheDocument();
    expect(screen.getByRole("switch", { name: "Payslips, on" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
  });

  it("shows the Your-team manager caution only while it is off with reports", () => {
    renderTab();

    expect(
      screen.getByText(/Arjun Rao approves leave and jobs for 3 people\./),
    ).toBeInTheDocument();

    cleanup();
    renderTab(
      settings({
        modules: [row({ key: "your_team", label: "Your team", companyEnabled: true })],
        managersWithReports: [{ userId: "u-mgr", name: "Arjun Rao", directReports: 3 }],
      }),
    );
    expect(screen.queryByText(/Arjun Rao approves/)).toBeNull();
  });

  it("lists only features with exceptions and links each to its sheet", () => {
    renderTab(
      settings({
        modules: [
          row({ overrideCount: 0 }),
          row({
            key: "your_team",
            label: "Your team",
            overrideCount: 2,
            companyEnabled: true,
          }),
        ],
      }),
    );

    expect(
      screen.getByText(
        "Everyone else follows the company settings. Open a feature to see who has a " +
          "different setting and why.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Your team" })).toHaveAttribute(
      "href",
      "/admin/settings?tab=employee-app&component=your_team",
    );
    // Once under the row and once in the exceptions summary.
    expect(screen.getAllByText("2 people have a separate setting")).toHaveLength(2);
    expect(screen.queryByRole("link", { name: "Payslips" })).toBeNull();
  });

  it("keeps module icons decorative with no accessible name or text", () => {
    renderTab();

    const iconSpans = document.querySelectorAll('span[aria-hidden="true"]');
    expect(iconSpans.length).toBeGreaterThan(0);
    for (const icon of iconSpans) expect(icon.textContent).toBe("");
    expect(screen.getByRole("switch", { name: "Payslips, on" }).textContent).toBe("");
  });
});

describe("ComponentRow: confirmation and save state", () => {
  it("asks before saving, and Cancel closes without a request", () => {
    renderTab();
    expect(sentRequests()).toHaveLength(0);

    fireEvent.click(screen.getByRole("switch", { name: "Payslips, on" }));

    const dialog = screen.getByRole("dialog", { name: "Turn off Payslips for everyone?" });
    expect(
      screen.getByText(
        "The Payslips option will disappear. Employees will not be able to view or " +
          "download payslips.",
      ),
    ).toBeInTheDocument();
    expect(dialog).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(sentRequests()).toHaveLength(0);
    expect(screen.getByRole("switch", { name: "Payslips, on" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
  });

  it("saves the asked value through the real action and shows Saved on the row", async () => {
    setRespond((url) => {
      if (url.endsWith("/users/me")) return owner();
      if (url.endsWith("/app-modules/global")) {
        return jsonResponse({ moduleKey: "payslips", enabled: false });
      }
      return jsonResponse({});
    });
    renderTab();

    fireEvent.click(screen.getByRole("switch", { name: "Payslips, on" }));
    fireEvent.click(screen.getByRole("button", { name: "Turn off Payslips" }));

    expect(await screen.findByText("Saved")).toBeInTheDocument();
    expect(sentRequests().map((req) => req.url)).toEqual([
      "https://api.test.example/api/v1/users/me",
      "https://api.test.example/api/v1/app-modules/global",
    ]);
    const put = sentRequests()[1];
    expect(put?.method).toBe("PUT");
    expect(put?.headers.get("Authorization")).toBe("Bearer tok-owner");
    expect(put?.body).toEqual({ moduleKey: "payslips", enabled: false });
  });

  it("shows the asked state and Saving… while the request is in flight", async () => {
    const gate = deferred<Response>();
    setRespond((url) => {
      if (url.endsWith("/users/me")) return owner();
      if (url.endsWith("/app-modules/global")) return gate.promise;
      return jsonResponse({});
    });
    renderTab();

    fireEvent.click(screen.getByRole("switch", { name: "Payslips, on" }));
    fireEvent.click(screen.getByRole("button", { name: "Turn off Payslips" }));

    expect(await screen.findByText("Saving…")).toBeInTheDocument();
    const saving = screen.getByRole("switch", { name: "Payslips, off" });
    expect(saving).toBeDisabled();
    expect(saving).toHaveAttribute("aria-busy", "true");
    gate.resolve(jsonResponse({ moduleKey: "payslips", enabled: false }));

    expect(await screen.findByText("Saved")).toBeInTheDocument();
    expect(screen.getByRole("switch", { name: "Payslips, on" })).toBeEnabled();
  });

  it("turning an off switch on sends true and maps a failure to the row status", async () => {
    setRespond((url) => {
      if (url.endsWith("/users/me")) return owner();
      if (url.endsWith("/app-modules/global")) {
        return jsonResponse({ error_code: "INTERNAL" }, 500);
      }
      return jsonResponse({});
    });
    renderTab();

    fireEvent.click(screen.getByRole("switch", { name: "Your team, off" }));
    fireEvent.click(screen.getByRole("button", { name: "Turn on Your team" }));

    const alert = await screen.findByText(
      "Something went wrong. Please try again in a few moments.",
    );
    expect(alert).toHaveAttribute("role", "status");
    const put = sentRequests().find((req) => req.url.endsWith("/app-modules/global"));
    expect(put?.body).toEqual({ moduleKey: "your_team", enabled: true });
    expect(screen.queryByText("Saved")).toBeNull();
  });
});
