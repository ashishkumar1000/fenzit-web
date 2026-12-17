import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { routes } from "../app/routes";
import { getToastsSnapshot, resetToastsForTests } from "../components/ui/toastStore";
import { clearSession, writeSession } from "../services/session";
import {
  clearApiBase,
  installFetchMock,
  jsonResponse,
  restoreFetchMock,
  sentTo,
  setRespond,
  useApiBase,
} from "../testing/fetchMock";

// A save blocked by an error on the other tab hands the draft over and moves
// the admin to that tab directly; the edit survives the redirect, then the
// handoff clears so the next save/revalidation loads fresh server values.

beforeAll(() => {
  useApiBase();
});

afterAll(() => {
  clearApiBase();
});

beforeEach(() => {
  installFetchMock();
  writeSession({ token: "t-config", name: "Staff Probe" });
  resetToastsForTests();
});

afterEach(() => {
  cleanup();
  restoreFetchMock();
  clearSession();
  window.localStorage.clear();
  resetToastsForTests();
});

function staffMe(): Record<string, unknown> {
  return {
    id: "99999999-9999-4999-8999-999999999999",
    role: "member",
    name: "Staff Probe",
    platformAdmin: true,
  };
}

function configPayload(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  const base = {
    android: {
      minVersion: "1.4.2",
      message: "Please update the Fenzit app to continue.",
      storeUrl: "https://play.google.com/store/apps/details?id=com.fenzit",
    },
    ios: {
      minVersion: "1.0.0",
      message: "Please update the Fenzit app to continue.",
      storeUrl: "https://apps.apple.com/app/id0000000000",
    },
    support: { email: "help@fenzit.com", phone: "+91 92792 30451" },
    app: { maintenanceBanner: "", apiTimeoutMs: 30000 },
    lastChange: { android: null, ios: null, app: null, support: null },
    liveAndroidVersion: "1.4.3",
  };
  return { ...base, ...overrides };
}

function hiddenBanner(): string | undefined {
  return document.querySelector<HTMLInputElement>('input[name="app.maintenanceBanner"]')?.value;
}

describe("AdminConfigPage: validation redirect hands the draft to the other tab", () => {
  it("keeps the edited banner through the redirect, saves it, and clears the handoff", async () => {
    const original = configPayload({
      support: { email: "not-an-email", phone: "+91 92792 30451" },
    });
    const updated = configPayload({
      support: { email: "help@fenzit.com", phone: "+91 92792 30451" },
      app: { maintenanceBanner: "Notice", apiTimeoutMs: 30000 },
    });
    let configCalls = 0;
    setRespond((url) => {
      if (url.endsWith("/users/me")) return jsonResponse(staffMe());
      if (url.endsWith("/api/v1/country-codes")) {
        return jsonResponse([{ dialCode: "+91", countryName: "India", iso2: "IN" }]);
      }
      if (url.endsWith("/admin/config/app-roadblocks")) {
        configCalls += 1;
        if (configCalls <= 2) return jsonResponse(original);
        return jsonResponse(updated);
      }
      return jsonResponse({}, 404);
    });
    const router = createMemoryRouter(routes, { initialEntries: ["/admin/config"] });
    render(<RouterProvider router={router} />);
    await screen.findByLabelText("Minimum version");
    fireEvent.change(screen.getByLabelText("Banner text"), { target: { value: "Notice" } });

    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

    expect(await screen.findByRole("heading", { name: "Support contacts" })).toBeTruthy();
    expect(router.state.location.search).toBe("?tab=support");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByRole("link", { name: "Support" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("alert").textContent).toBe(
      "Enter a valid email address, like name@fenzit.com.",
    );
    expect(screen.getByLabelText("Support email")).toHaveValue("not-an-email");
    expect(hiddenBanner()).toBe("Notice");
    expect(screen.getByRole("status")).toHaveTextContent("1 field needs a fix before saving");
    expect(sentTo("/admin/config/app-roadblocks").filter((r) => r.method === "PUT")).toHaveLength(
      0,
    );
    expect(configCalls).toBe(2);

    fireEvent.change(screen.getByLabelText("Support email"), {
      target: { value: "help@fenzit.com" },
    });
    expect(screen.queryByRole("alert")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

    await waitFor(() =>
      expect(sentTo("/admin/config/app-roadblocks").filter((r) => r.method === "PUT")).toHaveLength(
        1,
      ),
    );
    const put = sentTo("/admin/config/app-roadblocks").find((r) => r.method === "PUT");
    if (put === undefined) throw new Error("missing config PUT");
    expect(put.body).toEqual({
      android: configPayload().android,
      ios: configPayload().ios,
      support: { email: "help@fenzit.com", phone: "+919279230451" },
      app: { maintenanceBanner: "Notice", apiTimeoutMs: 30000 },
    });

    await waitFor(() => expect(configCalls).toBeGreaterThanOrEqual(4));
    await waitFor(() => expect(screen.getByText("All changes saved")).toBeInTheDocument());
    expect(screen.getByLabelText("Support email")).toHaveValue("help@fenzit.com");
    expect(screen.queryByRole("alert")).toBeNull();
    expect(hiddenBanner()).toBe("Notice");
    await waitFor(() => expect(getToastsSnapshot()).toHaveLength(1));
    expect(getToastsSnapshot()[0].tone).toBe("success");
  });

  it("drops the handoff when the target load fails so a later Support visit reads fresh values", async () => {
    const original = configPayload({
      support: { email: "not-an-email", phone: "+91 92792 30451" },
    });
    const fresh = configPayload({
      support: { email: "help@fenzit.com", phone: "+91 92792 30451" },
      app: { maintenanceBanner: "Saved later", apiTimeoutMs: 30000 },
    });
    let configReads = 0;
    setRespond((url) => {
      if (url.endsWith("/users/me")) return jsonResponse(staffMe());
      if (url.endsWith("/api/v1/country-codes")) {
        return jsonResponse([{ dialCode: "+91", countryName: "India", iso2: "IN" }]);
      }
      if (url.endsWith("/admin/config/app-roadblocks")) {
        configReads += 1;
        if (configReads === 1) return jsonResponse(original);
        if (configReads === 2) return jsonResponse({ error_code: "INTERNAL" }, 500);
        if (configReads === 3) return jsonResponse(original);
        return jsonResponse(fresh);
      }
      return jsonResponse({}, 404);
    });
    const router = createMemoryRouter(routes, { initialEntries: ["/admin/config"] });
    render(<RouterProvider router={router} />);
    await screen.findByLabelText("Minimum version");
    fireEvent.change(screen.getByLabelText("Banner text"), { target: { value: "Notice" } });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

    expect(await screen.findByText("We could not load this tab.")).toBeInTheDocument();
    expect(router.state.location.search).toBe("?tab=support");
    expect(configReads).toBe(2);

    // The redirected load failed. Leave, edit Mobile, then return to Support:
    // the failed redirect must not resurrect its stale draft over fresh data.
    fireEvent.click(screen.getByRole("link", { name: "Mobile apps" }));
    await screen.findByLabelText("Minimum version");
    expect(configReads).toBe(3);
    expect(hiddenBanner()).toBe("");
    fireEvent.change(screen.getByLabelText("Banner text"), { target: { value: "New" } });
    fireEvent.click(screen.getByRole("link", { name: "Support" }));
    const leave = await screen.findByRole("dialog");
    fireEvent.click(within(leave).getByRole("button", { name: "Leave and lose changes" }));

    expect(await screen.findByLabelText("Support email")).toHaveValue("help@fenzit.com");
    expect(hiddenBanner()).toBe("Saved later");
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
