import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { FlagControls } from "./FlagControls";
import { adminAccountAction } from "../adminAccountAction";
import type { DossierUser } from "../dossier-types";
import { writeSession } from "../../../services/session";
import {
  clearApiBase,
  installFetchMock,
  jsonResponse,
  restoreFetchMock,
  sentRequests,
  setRespond,
  useApiBase,
} from "../../../testing/fetchMock";

// The staff Account section's flag controls: nobody changes their own flag,
// staff can only be demoted, regular accounts can be disabled or enabled,
// every change asks first with its own question, and the action's wire
// request carries the exact flag plus the mapped error copy on refusal.

beforeAll(() => useApiBase());
afterAll(() => clearApiBase());

let flagRespond: (path: string) => Response;

beforeEach(() => {
  installFetchMock();
  writeSession({ token: "tok-1", name: "Gita" });
  flagRespond = (path) => {
    if (path.endsWith("/platform-admin")) {
      return jsonResponse({ userId: "u-1", platformAdmin: path.includes("promote") });
    }
    if (path.endsWith("/disable")) return jsonResponse({ userId: "u-1", disabled: true });
    if (path.endsWith("/enable")) return jsonResponse({ userId: "u-1", disabled: false });
    throw new TypeError(`unexpected path: ${path}`);
  };
  setRespond((url) => {
    const path = new URL(url).pathname;
    return flagRespond(path);
  });
});

afterEach(() => {
  cleanup();
  restoreFetchMock();
  window.localStorage.clear();
});

function user(overrides: Partial<DossierUser> = {}): DossierUser {
  return {
    id: "u-1",
    name: "Ravi",
    countryCode: "+91",
    phoneNumber: "9876543210",
    email: null,
    platformAdmin: false,
    disabled: false,
    createdAt: null,
    lastSignInAt: null,
    authCreatedAt: null,
    ...overrides,
  };
}

function renderControls(target: DossierUser, isSelf = false): void {
  const router = createMemoryRouter(
    [
      {
        path: "/admin/account",
        element: <FlagControls user={target} isSelf={isSelf} phone="9876543210" />,
        action: adminAccountAction,
      },
    ],
    { initialEntries: ["/admin/account?phone=9876543210"] },
  );
  render(<RouterProvider router={router} />);
}

describe("FlagControls: who sees what", () => {
  it("tells the signed-in staff member to ask another platform admin, with no controls", () => {
    renderControls(user(), true);
    expect(
      screen.getByText(
        "This is your own account. To change your own flag, ask another platform admin.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.queryByText("Account controls")).toBeNull();
  });

  it("offers promote and disable for an active regular account", () => {
    renderControls(user());
    expect(screen.getByText("Account controls")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Promote to staff" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Disable sign-in" })).toBeEnabled();
    expect(screen.queryByRole("button", { name: "Enable sign-in" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Demote from staff" })).toBeNull();
    expect(screen.queryByText(/can only be demoted here/)).toBeNull();
    const title = screen.getByText("Account controls").closest("p");
    expect(title?.querySelector("[aria-hidden='true']")).not.toBeNull();
  });

  it("offers enable instead of disable for a disabled regular account", () => {
    renderControls(user({ disabled: true }));
    expect(screen.getByRole("button", { name: "Enable sign-in" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Promote to staff" })).toBeEnabled();
    expect(screen.queryByRole("button", { name: "Disable sign-in" })).toBeNull();
  });

  it("offers only demote for a staff account and says why disabling is absent", () => {
    renderControls(user({ platformAdmin: true }));
    expect(screen.getByRole("button", { name: "Demote from staff" })).toBeEnabled();
    expect(
      screen.getByText("A staff account can only be demoted here, never disabled."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Disable sign-in" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Enable sign-in" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Promote to staff" })).toBeNull();
  });
});

describe("FlagControls: confirmation copy and cancel", () => {
  it("asks the right question and confirm label for each flag", () => {
    const cases = [
      {
        target: user(),
        trigger: "Promote to staff",
        question: "Promote to fenzit staff? They will open this console and can inspect any user.",
        confirm: "Yes, promote",
      },
      {
        target: user({ platformAdmin: true }),
        trigger: "Demote from staff",
        question:
          "Demote from fenzit staff? They lose staff access to the console and the lookup API.",
        confirm: "Yes, demote",
      },
      {
        target: user(),
        trigger: "Disable sign-in",
        question:
          "Disable the account? They cannot sign in anywhere. History is kept, and this is reversible.",
        confirm: "Yes, disable",
      },
      {
        target: user({ disabled: true }),
        trigger: "Enable sign-in",
        question: "Enable the account? They can sign in again.",
        confirm: "Yes, enable",
      },
    ];
    for (const { target, trigger, question, confirm } of cases) {
      renderControls(target);
      fireEvent.click(screen.getByRole("button", { name: trigger }));
      const group = screen.getByRole("group", { name: "Confirm the change" });
      expect(group).toHaveTextContent(question);
      expect(screen.getByRole("button", { name: confirm })).toBeEnabled();
      fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
      expect(screen.queryByRole("group", { name: "Confirm the change" })).toBeNull();
      expect(sentRequests()).toHaveLength(0);
      cleanup();
    }
  });
});

describe("FlagControls: wired intents", () => {
  it("promotes with value true and demotes with value false at the staff endpoint", async () => {
    renderControls(user());
    fireEvent.click(screen.getByRole("button", { name: "Promote to staff" }));
    fireEvent.click(screen.getByRole("button", { name: "Yes, promote" }));
    await waitFor(() => expect(sentRequests()).toHaveLength(1));
    expect(sentRequests()[0]?.url).toBe(
      "https://api.test.example/api/v1/admin/users/u-1/platform-admin",
    );
    expect(sentRequests()[0]?.method).toBe("POST");
    expect(sentRequests()[0]?.headers.get("Authorization")).toBe("Bearer tok-1");
    expect(sentRequests()[0]?.body).toEqual({ value: true });
    cleanup();

    renderControls(user({ platformAdmin: true }));
    fireEvent.click(screen.getByRole("button", { name: "Demote from staff" }));
    fireEvent.click(screen.getByRole("button", { name: "Yes, demote" }));
    await waitFor(() => expect(sentRequests().length).toBeGreaterThanOrEqual(2));
    const demote = sentRequests().at(-1);
    expect(demote?.url).toBe("https://api.test.example/api/v1/admin/users/u-1/platform-admin");
    expect(demote?.body).toEqual({ value: false });
  });

  it("disables and enables through their own paths with no body", async () => {
    renderControls(user());
    fireEvent.click(screen.getByRole("button", { name: "Disable sign-in" }));
    fireEvent.click(screen.getByRole("button", { name: "Yes, disable" }));
    await waitFor(() => expect(sentRequests()).toHaveLength(1));
    const disable = sentRequests()[0];
    expect(disable?.url).toBe("https://api.test.example/api/v1/admin/users/u-1/disable");
    expect(disable?.method).toBe("POST");
    expect(disable?.headers.get("Authorization")).toBe("Bearer tok-1");
    expect(disable?.body).toBeUndefined();
    cleanup();

    renderControls(user({ disabled: true }));
    fireEvent.click(screen.getByRole("button", { name: "Enable sign-in" }));
    fireEvent.click(screen.getByRole("button", { name: "Yes, enable" }));
    await waitFor(() => expect(sentRequests().length).toBeGreaterThanOrEqual(2));
    const enable = sentRequests().at(-1);
    expect(enable?.url).toBe("https://api.test.example/api/v1/admin/users/u-1/enable");
    expect(enable?.body).toBeUndefined();
  });

  it("maps each backend refusal to plain-English copy beside the controls", async () => {
    const cases: Array<[Response, string]> = [
      [
        jsonResponse({ error_code: "PLATFORM_ADMIN_SELF", message: "self" }, 409),
        "The backend refused: you cannot change your own staff flag. Ask another platform admin.",
      ],
      [
        jsonResponse({ error_code: "RESOURCE_NOT_FOUND", message: "gone" }, 404),
        "That account no longer exists.",
      ],
      [
        jsonResponse({ error_code: "FORBIDDEN", message: "no" }, 403),
        "Your sign-in can no longer do this.",
      ],
      [
        jsonResponse({ error_code: "INTERNAL_ERROR", message: "boom" }, 500),
        "The change did not go through. Try again.",
      ],
    ];
    for (const [response, message] of cases) {
      flagRespond = () => response;
      renderControls(user());
      fireEvent.click(screen.getByRole("button", { name: "Disable sign-in" }));
      fireEvent.click(screen.getByRole("button", { name: "Yes, disable" }));
      expect(await screen.findByRole("alert")).toHaveTextContent(message);
      expect(screen.getByRole("button", { name: "Disable sign-in" })).toBeEnabled();
      cleanup();
    }
  });
});
