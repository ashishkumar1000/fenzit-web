import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { fireEvent, render, screen, within } from "@testing-library/react";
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

function page(rows: AppModuleMemberRow[]): AppModuleMembersPage {
  return { rows, total: rows.length, page: 1, pageSize: 20 };
}

function renderSheet(members: AppModuleMembersPage) {
  const router = createMemoryRouter(
    [
      {
        path: "/admin/settings",
        element: (
          <OverrideSheet
            component={MODULE.key}
            module={MODULE}
            members={members}
            search=""
            page={1}
            closeHref="/admin/settings"
          />
        ),
        action: adminSettingsAction,
      },
    ],
    { initialEntries: ["/admin/settings?tab=employee-app&component=payslips"] },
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

describe("OverrideSheet: one person's override and confirmation", () => {
  it("marks the member's current value across the three-way control", () => {
    renderSheet(
      page([
        member({ overrides: {} }),
        member({ userId: "u-b", overrides: { payslips: true } }),
        member({ userId: "u-c", overrides: { payslips: false } }),
      ]),
    );

    const groups = screen.getAllByRole("group", { name: "Payslips for this person" });
    expect(groups).toHaveLength(3);
    const pressed = (index: number) =>
      groups[index]?.querySelectorAll('button[aria-pressed="true"]')[0]?.textContent;
    expect(pressed(0)).toBe("Company");
    expect(pressed(1)).toBe("On");
    expect(pressed(2)).toBe("Off");
  });

  it("asks with the person's copy, cancels with no request, and saves company choice", async () => {
    renderSheet(page([member()]));

    const group = screen.getByRole("group", { name: "Payslips for this person" });
    const company = group.querySelectorAll("button")[0] as HTMLButtonElement;
    fireEvent.click(company);

    const confirmDialog = screen.getByRole("dialog", {
      name: "Use the company setting for Payslips?",
    });
    expect(
      screen.getByText("Meena Kulkarni will now follow the company setting. It is currently on."),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Their separate setting will be removed. You can set a different choice for them again at any time.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Use company setting" })).toBeInTheDocument();
    expect(confirmDialog).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog", { name: /Use the company setting/ })).toBeNull();
    expect(sentRequests()).toHaveLength(0);

    fireEvent.click(company);
    fireEvent.click(screen.getByRole("button", { name: "Use company setting" }));

    expect(await screen.findByText("Saved")).toBeInTheDocument();
    expect(
      screen.getByRole("dialog", { name: /People with their own setting/ }),
    ).toBeInTheDocument();
    expect(sentRequests().map((req) => req.url)).toEqual([
      "https://api.test.example/api/v1/users/me",
      "https://api.test.example/api/v1/members/u-a/app-modules",
    ]);
    const put = sentRequests()[1];
    expect(put?.method).toBe("PUT");
    expect(put?.headers.get("Authorization")).toBe("Bearer tok-owner");
    expect(put?.body).toEqual({ moduleKey: "payslips", enabled: null });
  });

  it("saves an explicit on and off value for the person", async () => {
    renderSheet(page([member()]));
    const group = screen.getByRole("group", { name: "Payslips for this person" });
    const buttons = group.querySelectorAll("button");
    fireEvent.click(buttons[2] as HTMLButtonElement); // Off
    fireEvent.click(screen.getByRole("button", { name: "Turn off Payslips" }));

    expect(await screen.findByText("Saved")).toBeInTheDocument();
    expect(sentRequests().find((req) => req.method === "PUT")?.body).toEqual({
      moduleKey: "payslips",
      enabled: false,
    });
  });

  it("shows Saving…, disables the control and maps a failed save to the row status", async () => {
    const gate = deferred<Response>();
    setRespond((url) => {
      if (url.endsWith("/users/me")) return owner();
      if (url.includes("/members/u-a/app-modules")) return gate.promise;
      return jsonResponse({});
    });
    renderSheet(page([member()]));
    const group = screen.getByRole("group", { name: "Payslips for this person" });
    fireEvent.click(group.querySelectorAll("button")[1] as HTMLButtonElement); // On
    fireEvent.click(screen.getByRole("button", { name: "Turn on Payslips" }));

    expect(await screen.findByText("Saving…")).toBeInTheDocument();
    for (const button of screen.getAllByRole("button", { name: /^(Company|On|Off)$/ })) {
      expect(button).toBeDisabled();
    }
    gate.resolve(jsonResponse({ error_code: "INTERNAL" }, 500));

    const error = await screen.findByText(
      "Something went wrong. Please try again in a few moments.",
    );
    expect(error).toHaveAttribute("role", "status");
    expect(
      screen.getByRole("dialog", { name: /People with their own setting/ }),
    ).toBeInTheDocument();
  });

  it("shows Saved only on the member row that saved, leaving the other row empty", async () => {
    renderSheet(
      page([
        member(),
        member({ membershipId: "m-2", userId: "u-b", name: "Arjun Rao", employeeCode: "EMP-3" }),
      ]),
    );

    const groups = screen.getAllByRole("group", { name: "Payslips for this person" });
    fireEvent.click(groups[0]?.querySelectorAll("button")[1] as HTMLButtonElement); // On
    fireEvent.click(screen.getByRole("button", { name: "Turn on Payslips" }));
    expect(await screen.findByText("Saved")).toBeInTheDocument();

    const firstRow = screen.getByText("Meena Kulkarni").closest("li") as HTMLElement;
    const secondRow = screen.getByText("Arjun Rao").closest("li") as HTMLElement;
    expect(within(firstRow).getByRole("status")).toHaveTextContent("Saved");
    expect(within(secondRow).getByRole("status").textContent).toBe("");
    expect(sentRequests().filter((req) => req.method === "PUT")).toHaveLength(1);
  });

  it("shows a save error only on the member row whose request failed", async () => {
    setRespond((url) => {
      if (url.endsWith("/users/me")) return owner();
      if (url.includes("/members/u-a/app-modules")) {
        return jsonResponse({ error_code: "INTERNAL" }, 500);
      }
      return jsonResponse({});
    });
    renderSheet(
      page([
        member(),
        member({ membershipId: "m-2", userId: "u-b", name: "Arjun Rao", employeeCode: "EMP-3" }),
      ]),
    );

    const groups = screen.getAllByRole("group", { name: "Payslips for this person" });
    fireEvent.click(groups[0]?.querySelectorAll("button")[1] as HTMLButtonElement); // On
    fireEvent.click(screen.getByRole("button", { name: "Turn on Payslips" }));
    const error = await screen.findByText(
      "Something went wrong. Please try again in a few moments.",
    );

    const firstRow = screen.getByText("Meena Kulkarni").closest("li") as HTMLElement;
    const secondRow = screen.getByText("Arjun Rao").closest("li") as HTMLElement;
    expect(firstRow).toContainElement(error);
    expect(within(secondRow).getByRole("status").textContent).toBe("");
  });
});
