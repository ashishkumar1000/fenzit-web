import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter, RouterProvider, useLocation } from "react-router";
import {
  clearApiBase,
  installFetchMock,
  jsonResponse,
  restoreFetchMock,
  setRespond,
  useApiBase,
} from "../../../testing/fetchMock";
import { clearSession, writeSession } from "../../../services/session";
import { resetIdentityCacheForTests } from "../identityCache";
import { OverrideSheet } from "./OverrideSheet";
import { adminSettingsAction } from "./settingsLoaders";
import type {
  AppModuleKey,
  AppModuleMap,
  AppModuleMemberRow,
  AppModuleMembersPage,
  AppModuleSettingRow,
} from "./settingsApi";

// happy-dom has no modal dialog stack; the component only needs showModal to exist.
const originalShowModal = HTMLDialogElement.prototype.showModal;

const MODULE: AppModuleSettingRow = {
  key: "payslips",
  label: "Payslips",
  description: "Their Payslips row disappears.",
  defaultEnabled: true,
  companyEnabled: true,
  overrideCount: 2,
};

function map(enabled: boolean): AppModuleMap {
  const keys: AppModuleKey[] = [
    "apply_leave",
    "shift_location_policy",
    "my_month",
    "leave_history",
    "payslips",
    "your_team",
    "create_jobs",
  ];
  return Object.fromEntries(keys.map((key) => [key, enabled])) as AppModuleMap;
}

function member(overrides: Partial<AppModuleMemberRow> = {}): AppModuleMemberRow {
  return {
    membershipId: "m-1",
    userId: "u-a",
    name: "Meena Kulkarni",
    employeeCode: "EMP-002",
    status: "active",
    overrides: {},
    effective: map(true),
    ...overrides,
  };
}

function page(rows: AppModuleMemberRow[], overrides: Partial<AppModuleMembersPage> = {}) {
  return { rows, total: rows.length, page: 1, pageSize: 20, ...overrides };
}

function Host({
  members,
  module = MODULE,
  search = "",
  currentPage = 1,
}: {
  members: AppModuleMembersPage;
  module?: AppModuleSettingRow;
  search?: string;
  currentPage?: number;
}) {
  const location = useLocation();
  const open = new URLSearchParams(location.search).has("component");
  return (
    <>
      <p data-testid="location">{`${location.pathname}${location.search}`}</p>
      {open ? (
        <OverrideSheet
          component={module.key}
          module={module}
          members={members}
          search={search}
          page={currentPage}
          closeHref="/admin/settings"
        />
      ) : (
        <p>Sheet closed</p>
      )}
    </>
  );
}

function renderSheet(
  members: AppModuleMembersPage,
  options: {
    module?: AppModuleSettingRow;
    search?: string;
    currentPage?: number;
    entry?: string;
  } = {},
) {
  const router = createMemoryRouter(
    [
      {
        path: "/admin/settings",
        element: (
          <Host
            members={members}
            module={options.module}
            search={options.search}
            currentPage={options.currentPage}
          />
        ),
        action: adminSettingsAction,
      },
    ],
    {
      initialEntries: [options.entry ?? "/admin/settings?tab=employee-app&component=payslips"],
    },
  );
  render(<RouterProvider router={router} />);
  return router;
}

function owner(): Response {
  return jsonResponse({ id: "u-own", role: "company_admin", name: "Ravi", platformAdmin: false });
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

describe("OverrideSheet: roster, empty state and closing", () => {
  it("opens as a labelled dialog, focuses search, and names the company value", () => {
    renderSheet(page([member()]));

    const dialog = screen.getByRole("dialog", {
      name: "People with their own setting — Payslips",
    });
    expect(dialog).toHaveAttribute("open", "");
    expect(
      screen.getByText("Everyone else follows the company setting, which is on."),
    ).toBeInTheDocument();
    const search = screen.getByLabelText("Search by employee name or ID");
    expect(search).toHaveValue("");
    expect(document.activeElement).toBe(search);
    expect(screen.getByText("Meena Kulkarni")).toBeInTheDocument();
    expect(screen.getByText("EMP-002")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Close" })).toBeInTheDocument();
  });

  it("shows the off company hint and both empty messages", () => {
    renderSheet(page([]), { module: { ...MODULE, companyEnabled: false } });
    expect(
      screen.getByText("Everyone else follows the company setting, which is off."),
    ).toBeInTheDocument();
    expect(screen.getByText("No one has a separate setting yet.")).toBeInTheDocument();

    cleanup();
    renderSheet(page([]), { search: "meena" });
    expect(screen.getByText("No one matches “meena”.")).toBeInTheDocument();
  });

  it("falls back to a neutral name when the member has none", () => {
    renderSheet(page([member({ name: null }) as AppModuleMemberRow]));
    expect(screen.getByText("Name not available")).toBeInTheDocument();
  });

  it("closes by the close button and by a backdrop click", async () => {
    const router = renderSheet(page([member()]));
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    await waitFor(() =>
      expect(screen.getByTestId("location")).toHaveTextContent("/admin/settings"),
    );
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(router.state.location.search).toBe("");

    cleanup();
    renderSheet(page([member()]));
    const dialog = screen.getByRole("dialog");
    fireEvent.click(screen.getByText("Meena Kulkarni"));
    expect(dialog).toHaveAttribute("open", "");
    fireEvent.click(dialog);
    await waitFor(() => expect(screen.getByText("Sheet closed")).toBeInTheDocument());
  });

  it("submits the search with the tab and component kept in the address", async () => {
    renderSheet(page([member()]), {
      entry: "/admin/settings?tab=employee-app&component=payslips&q=meena",
      search: "meena",
    });
    fireEvent.change(screen.getByLabelText("Search by employee name or ID"), {
      target: { value: "ravi" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));

    await waitFor(() =>
      expect(screen.getByTestId("location")).toHaveTextContent(
        "/admin/settings?tab=employee-app&component=payslips&q=ravi",
      ),
    );
  });
});

describe("OverrideSheet: pagination", () => {
  it("shows the range and only the links that exist, preserving search", () => {
    renderSheet(page([], { total: 45, page: 2, pageSize: 20 }), {
      search: "meena",
      currentPage: 2,
    });

    expect(screen.getByText("21–40 of 45")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Previous" })).toHaveAttribute(
      "href",
      "/admin/settings?tab=employee-app&component=payslips&q=meena",
    );
    expect(screen.getByRole("link", { name: "Next" })).toHaveAttribute(
      "href",
      "/admin/settings?tab=employee-app&component=payslips&q=meena&page=3",
    );
  });

  it("hides the footer on one page and hides Previous on the first page", () => {
    renderSheet(page([], { total: 5, page: 1, pageSize: 20 }));
    expect(screen.queryByText(/of 5/)).toBeNull();
    expect(screen.queryByRole("link", { name: "Previous" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Next" })).toBeNull();

    cleanup();
    renderSheet(page([], { total: 45, page: 1, pageSize: 20 }), { currentPage: 1 });
    expect(screen.queryByRole("link", { name: "Previous" })).toBeNull();
    expect(screen.getByRole("link", { name: "Next" })).toHaveAttribute(
      "href",
      "/admin/settings?tab=employee-app&component=payslips&page=2",
    );

    cleanup();
    renderSheet(page([], { total: 45, page: 3, pageSize: 20 }), { currentPage: 3 });
    expect(screen.getByRole("link", { name: "Previous" })).toHaveAttribute(
      "href",
      "/admin/settings?tab=employee-app&component=payslips&page=2",
    );
    expect(screen.queryByRole("link", { name: "Next" })).toBeNull();
  });
});
