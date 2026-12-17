import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { routes } from "../app/routes";
import { clearSession, writeSession } from "../services/session";
import {
  clearApiBase,
  installFetchMock,
  jsonResponse,
  restoreFetchMock,
  setRespond,
  sentRequests,
  useApiBase,
} from "../testing/fetchMock";

// A non-staff caller who types /admin/config. The loader refuses before it
// reads any settings, so the page shows the locked-door card: the art says
// why, the heading and helper say it in words, and the link goes back. The
// tab strip and the save controls must not render — they belong to staff.

beforeAll(() => {
  useApiBase();
});

afterAll(() => {
  clearApiBase();
});

beforeEach(() => {
  installFetchMock();
  writeSession({ token: "t-config", name: "Probe Member" });
  setRespond(respondDefault);
});

afterEach(() => {
  cleanup();
  restoreFetchMock();
  clearSession();
  window.localStorage.clear();
});

function respondDefault(url: string): Response {
  if (url.endsWith("/users/me")) {
    return jsonResponse({
      id: "22222222-2222-4222-8222-222222222222",
      role: "member",
      name: "Probe Member",
      platformAdmin: false,
    });
  }
  return jsonResponse({ data: [], nextCursor: null, hasMore: false });
}

function renderConfig(): ReturnType<typeof render> {
  const router = createMemoryRouter(routes, { initialEntries: ["/admin/config"] });
  return render(<RouterProvider router={router} />);
}

function staffMe(): Record<string, unknown> {
  return {
    id: "99999999-9999-4999-8999-999999999999",
    role: "member",
    name: "Staff Probe",
    platformAdmin: true,
  };
}

function configPayload(): Record<string, unknown> {
  return {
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
}

describe("AdminConfigPage: forbidden", () => {
  it("draws the locked staff door and hides it from screen readers", async () => {
    renderConfig();

    await screen.findByRole("heading", { level: 1, name: "You do not have access to this page" });
    const art = document.querySelector('svg[focusable="false"]');
    expect(art).toBeTruthy();
    expect(art?.getAttribute("aria-hidden")).toBe("true");
  });

  it("keeps the refusal in words: one h1, the reason and the way back", async () => {
    renderConfig();

    expect(
      await screen.findByRole("heading", { level: 1, name: "You do not have access to this page" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Only Fenzit staff can change app settings.")).toBeInTheDocument();
    const back = screen.getByRole("link", { name: "Back to overview" });
    expect(back).toHaveAttribute("href", "/admin");

    // One heading, and it names the section for assistive technology.
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    const section = screen.getByRole("region", { name: "You do not have access to this page" });
    expect(section).toBeInTheDocument();
  });

  it("does not show the staff tab strip or read any settings", async () => {
    renderConfig();

    await screen.findByRole("heading", { level: 1, name: "You do not have access to this page" });
    expect(screen.queryByRole("navigation", { name: "App settings sections" })).toBeNull();
    expect(screen.queryByRole("button", { name: /save/i })).toBeNull();
    // Only the identity read happened; the settings endpoints were never hit.
    const requests = sentRequests();
    expect(requests.length).toBeGreaterThan(0);
    expect(requests.every((request) => request.url.endsWith("/users/me"))).toBe(true);
  });
});

describe("AdminConfigPage: a tab that could not load", () => {
  it("keeps the tab strip, the sentence and the retry, and adds the section scene", async () => {
    // Staff reach the page; the tab's own read is the one on the floor, so
    // the failure belongs to the panel and the door card never renders.
    setRespond((url) => {
      if (url.endsWith("/users/me")) {
        return jsonResponse({
          id: "99999999-9999-4999-8999-999999999999",
          role: "member",
          name: "Staff Probe",
          platformAdmin: true,
        });
      }
      if (url.endsWith("/admin/config/app-roadblocks")) {
        return jsonResponse({ message: "boom" }, 500);
      }
      return jsonResponse({ data: [], nextCursor: null, hasMore: false });
    });

    renderConfig();

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("We could not load this tab");
    expect(alert).toHaveTextContent("Check your connection and try again.");
    expect(screen.getByRole("button", { name: "Try again" })).toBeEnabled();
    expect(screen.getByRole("navigation", { name: "App settings sections" })).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "You do not have access to this page" }),
    ).toBeNull();
  });

  it("disables Try again while the retry is in flight, then renders the form", async () => {
    let calls = 0;
    let resolveSecond: (response: Response) => void = () => {};
    setRespond((url) => {
      if (url.endsWith("/users/me")) return jsonResponse(staffMe());
      if (url.endsWith("/admin/config/app-roadblocks")) {
        calls += 1;
        if (calls === 1) return jsonResponse({ message: "boom" }, 500);
        return new Promise<Response>((resolve) => {
          resolveSecond = resolve;
        });
      }
      return jsonResponse({}, 404);
    });
    renderConfig();

    const retry = await screen.findByRole("button", { name: "Try again" });
    expect(retry).toBeEnabled();
    fireEvent.click(retry);

    const trying = await screen.findByRole("button", { name: "Trying again…" });
    expect(trying).toBeDisabled();
    expect(calls).toBe(2);

    await act(async () => {
      resolveSecond(jsonResponse(configPayload()));
    });

    expect(await screen.findByLabelText("Minimum version")).toHaveValue("1.4.2");
    expect(calls).toBe(2);
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
