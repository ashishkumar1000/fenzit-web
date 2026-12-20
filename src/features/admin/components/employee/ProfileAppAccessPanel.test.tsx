import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { ProfileAppAccessPanel } from "./ProfileAppAccessPanel";
import { employeeProfileAction } from "../../employeeProfileLoaders";
import type { AppModuleMemberDetail } from "../../settings/settingsApi";
import { writeSession } from "../../../../services/session";
import {
  clearApiBase,
  installFetchMock,
  jsonResponse,
  restoreFetchMock,
  sentRequests,
  setRespond,
  useApiBase,
} from "../../../../testing/fetchMock";
// The profile's App access tab: a failed read retries, the owner is read-only
// while a non-owner company admin keeps the per-person controls, an inactive
// person keeps the rows with a notice, each row shows the company default and
// last change, and an override change asks first, posts the exact value to
// the member endpoint, and reports saving/saved/error in place.
beforeAll(() => useApiBase());
afterAll(() => clearApiBase());
let putRespond: () => Response | Promise<Response>;
beforeEach(() => {
  installFetchMock();
  writeSession({ token: "tok-1", name: "Ravi" });
  putRespond = () => jsonResponse({ moduleKey: "apply_leave", enabled: true });
  setRespond((url) => {
    if (url.endsWith("/users/me")) {
      return jsonResponse({
        id: "u-owner",
        role: "company_admin",
        name: "Ravi Kumar",
        platformAdmin: false,
        email: "ravi@example.com",
        countryCode: "+91",
        phoneNumber: "9900000001",
        employeeCode: null,
        status: "active",
        tenant: { id: "t-1" },
      });
    }
    if (url.endsWith("/api/v1/members/u-1/app-modules")) {
      return putRespond();
    }
    throw new TypeError(`offline in tests: ${url}`);
  });
});
afterEach(() => {
  cleanup();
  restoreFetchMock();
  window.localStorage.clear();
});
function accessDetail(overrides: Partial<AppModuleMemberDetail> = {}): AppModuleMemberDetail {
  return {
    membershipId: "m-1",
    userId: "u-1",
    name: "Asha V",
    employeeCode: "EMP-1",
    role: "employee",
    status: "active",
    modules: [
      {
        key: "apply_leave",
        label: "Apply for leave",
        companyEnabled: true,
        overrideEnabled: null,
        effective: true,
        updatedAt: null,
        updatedBy: null,
        updatedByName: null,
      },
      {
        key: "payslips",
        label: "Payslips",
        companyEnabled: false,
        overrideEnabled: false,
        effective: false,
        updatedAt: "2026-11-20T06:00:00Z",
        updatedBy: "u-owner",
        updatedByName: "Ravi Kumar",
      },
      {
        key: "my_month",
        label: "My month",
        companyEnabled: true,
        overrideEnabled: true,
        effective: true,
        updatedAt: "2026-11-20T06:00:00Z",
        updatedBy: "u-owner",
        updatedByName: null,
      },
    ],
    ...overrides,
  };
}
function renderPanel(
  access: Parameters<typeof ProfileAppAccessPanel>[0]["access"],
  options: { memberName?: string; isOwner?: boolean; loader?: () => null | Promise<null> } = {},
) {
  const router = createMemoryRouter(
    [
      {
        path: "/admin/company/employees/:userId",
        element: (
          <ProfileAppAccessPanel
            access={access}
            memberName={options.memberName ?? "Asha V"}
            isOwner={options.isOwner ?? false}
          />
        ),
        action: employeeProfileAction,
        loader: options.loader,
        HydrateFallback: () => null,
      },
    ],
    { initialEntries: ["/admin/company/employees/u-1"] },
  );
  render(<RouterProvider router={router} />);
  return router;
}
function rowFor(label: string): HTMLElement {
  const row = screen.getByText(label).closest("li");
  if (row === null) throw new Error(`no row for ${label}`);
  return row;
}
describe("ProfileAppAccessPanel: header and read states", () => {
  it("renders the card header, management link, company defaults and last-change lines", () => {
    renderPanel({ ok: true, data: accessDetail() });
    expect(screen.getByRole("heading", { name: "App access" })).toBeInTheDocument();
    expect(
      screen.getByText(
        "These settings apply only to this employee. If a setting says Company, the employee follows the company choice.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Manage settings for everyone" })).toHaveAttribute(
      "href",
      "/admin/settings",
    );
    const leave = rowFor("Apply for leave");
    expect(within(leave).getByText("Company setting: on")).toBeInTheDocument();
    expect(within(leave).queryByText(/Changed by/)).toBeNull();
    expect(within(leave).getByRole("button", { name: "Company" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(within(leave).getByRole("button", { name: "On" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    const payslips = rowFor("Payslips");
    expect(within(payslips).getByText("Company setting: off")).toBeInTheDocument();
    expect(within(payslips).getByText("Changed by Ravi Kumar on 20 Nov 2026")).toBeInTheDocument();
    expect(within(payslips).getByRole("button", { name: "Off" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    const month = rowFor("My month");
    expect(
      within(month).getByText("Changed by a company owner on 20 Nov 2026"),
    ).toBeInTheDocument();
    expect(within(month).getByRole("button", { name: "On" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });
  it("offers a retry on a failed read and says Trying… while the revalidation runs", async () => {
    let calls = 0;
    let release: () => void = () => {};
    const loader = (): null | Promise<null> => {
      calls += 1;
      if (calls === 1) return null;
      return new Promise<null>((resolve) => {
        release = () => resolve(null);
      });
    };
    renderPanel({ ok: false }, { loader });
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "We could not load this employee's app settings.",
    );
    const retry = screen.getByRole("button", { name: "Try again" });
    fireEvent.click(retry);
    await waitFor(() => expect(screen.getByRole("button", { name: "Trying…" })).toBeDisabled());
    await act(async () => {
      release();
    });
    await waitFor(() => expect(screen.getByRole("button", { name: "Try again" })).toBeEnabled());
    expect(calls).toBeGreaterThanOrEqual(2);
  });
  it("makes the real owner read-only and falls back to the route's member name", () => {
    renderPanel(
      { ok: true, data: accessDetail({ name: null, role: "company_admin" }) },
      { memberName: "Route Name", isOwner: true },
    );
    expect(
      screen.getByText("Route Name is the company owner. Their app access cannot be changed here."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("listitem")).toBeNull();
    expect(screen.queryByRole("button", { name: "On" })).toBeNull();
  });

  it("keeps the per-person controls for a non-owner company admin", () => {
    renderPanel(
      { ok: true, data: accessDetail({ name: null, role: "company_admin" }) },
      { memberName: "Route Name", isOwner: false },
    );
    expect(screen.queryByText(/cannot be changed here/)).toBeNull();
    expect(screen.getAllByRole("listitem")).toHaveLength(3);
    expect(screen.getAllByRole("group", { name: /for this person/ })).toHaveLength(3);
    expect(screen.getAllByRole("button", { name: "On" }).length).toBeGreaterThan(0);
  });

  it("keeps the rows usable for an inactive person with a notice", () => {
    renderPanel(
      { ok: true, data: accessDetail({ name: null, status: "invited" }) },
      { memberName: "Route Name" },
    );
    expect(
      screen.getByText(
        "This person is not active right now. These settings will apply when they become active.",
      ),
    ).toBeInTheDocument();
    expect(screen.getAllByRole("listitem")).toHaveLength(3);
    expect(screen.getAllByRole("group", { name: /for this person/ })).toHaveLength(3);
  });
});

describe("ProfileAppAccessPanel: changing an override", () => {
  it("asks first, sends the member PUT with the chosen value, and shows Saving… then Saved", async () => {
    let release: (value: Response) => void = () => {};
    putRespond = () =>
      new Promise<Response>((resolve) => {
        release = resolve;
      });
    renderPanel({ ok: true, data: accessDetail() });
    const leave = rowFor("Apply for leave");
    fireEvent.click(within(leave).getByRole("button", { name: "On" }));

    const dialog = screen.getByRole("dialog", {
      name: "Turn on Apply for leave for Asha V?",
    });
    expect(
      within(dialog).getByRole("button", { name: "Turn on Apply for leave" }),
    ).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Turn on Apply for leave" }));

    expect(await within(leave).findByRole("status")).toHaveTextContent("Saving…");
    for (const button of within(leave).getAllByRole("button")) {
      expect(button).toBeDisabled();
    }
    await waitFor(() => expect(sentRequests().some((r) => r.method === "PUT")).toBe(true));
    const put = sentRequests().find((r) => r.method === "PUT");
    expect(put?.url).toBe("https://api.test.example/api/v1/members/u-1/app-modules");
    expect(put?.headers.get("Authorization")).toBe("Bearer tok-1");
    expect(put?.body).toEqual({ moduleKey: "apply_leave", enabled: true });

    await act(async () => {
      release(jsonResponse({ moduleKey: "apply_leave", enabled: true }));
    });
    await waitFor(() => expect(within(leave).getByRole("status")).toHaveTextContent("Saved"));
    expect(within(leave).getByRole("button", { name: "On" })).toBeEnabled();
  });

  it("cancels without posting, and confirms Company as enabled null", async () => {
    renderPanel({ ok: true, data: accessDetail() });
    const payslips = rowFor("Payslips");
    fireEvent.click(within(payslips).getByRole("button", { name: "Off" }));
    const off = screen.getByRole("dialog", { name: "Turn off Payslips for Asha V?" });
    expect(off).toBeInTheDocument();
    fireEvent.click(within(off).getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(sentRequests()).toHaveLength(0);

    fireEvent.click(within(payslips).getByRole("button", { name: "Company" }));
    const company = screen.getByRole("dialog", {
      name: "Use the company setting for Payslips?",
    });
    fireEvent.click(within(company).getByRole("button", { name: "Use company setting" }));
    await waitFor(() => expect(sentRequests().some((r) => r.method === "PUT")).toBe(true));
    const put = sentRequests().find((r) => r.method === "PUT");
    expect(put?.body).toEqual({ moduleKey: "payslips", enabled: null });
    await waitFor(() => expect(within(payslips).getByRole("status")).toHaveTextContent("Saved"));
  });

  it("shows the mapped save error in the row's status and leaves the controls enabled", async () => {
    putRespond = () => jsonResponse({ error_code: "INTERNAL_ERROR" }, 500);
    renderPanel({ ok: true, data: accessDetail() });
    const month = rowFor("My month");
    fireEvent.click(within(month).getByRole("button", { name: "Off" }));
    const dialog = screen.getByRole("dialog", { name: "Turn off My month for Asha V?" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Turn off My month" }));
    await waitFor(() =>
      expect(within(month).getByRole("status")).toHaveTextContent(
        "Something went wrong. Please try again in a few moments.",
      ),
    );
    expect(within(month).getByRole("button", { name: "On" })).toBeEnabled();
    expect(within(month).getByRole("status")).not.toHaveTextContent("Saved");
  });
});
