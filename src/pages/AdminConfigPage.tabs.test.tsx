import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { routes } from "../app/routes";
import { clearSession, writeSession } from "../services/session";
import {
  clearApiBase,
  installFetchMock,
  jsonResponse,
  restoreFetchMock,
  sentRequests,
  sentTo,
  setRespond,
  useApiBase,
} from "../testing/fetchMock";

// Staff tabs on App settings: each ?tab= reads only its own data, draws its
// own form/tab, and a tab switch shows the target skeleton while it loads.

beforeAll(() => {
  useApiBase();
});

afterAll(() => {
  clearApiBase();
});

beforeEach(() => {
  installFetchMock();
  writeSession({ token: "t-config", name: "Staff Probe" });
});

afterEach(() => {
  cleanup();
  restoreFetchMock();
  clearSession();
  window.localStorage.clear();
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
    ...overrides,
  };
}

function reviewsPayload(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    items: [
      {
        review_id: "r-1",
        author_name: "Asha Rao",
        star_rating: 4,
        text: "Love it",
        language: "en",
        app_version_name: "1.4.1",
        app_version_code: 100,
        device: "Pixel 8",
        android_os_version: 34,
        thumbs_up: 2,
        review_updated_at: new Date().toISOString(),
        reply_text: null,
        reply_updated_at: null,
      },
    ],
    nextCursor: null,
    summary: { count: 1, avgStars: 4, unreplied: 1, byStar: [0, 0, 0, 0, 1] },
    sync: { data: null, fetchedAt: new Date().toISOString(), stale: false, error: null },
    ...overrides,
  };
}

function renderConfigAt(entry: string): ReturnType<typeof render> {
  const router = createMemoryRouter(routes, { initialEntries: [entry] });
  return render(<RouterProvider router={router} />);
}

describe("AdminConfigPage: staff tabs", () => {
  it("loads the mobile tab by default and links all four sections", async () => {
    setRespond((url) => {
      if (url.endsWith("/users/me")) return jsonResponse(staffMe());
      if (url.endsWith("/admin/config/app-roadblocks")) return jsonResponse(configPayload());
      return jsonResponse({}, 404);
    });

    renderConfigAt("/admin/config");

    expect(await screen.findByRole("heading", { level: 1, name: "App settings" })).toBeTruthy();
    expect(await screen.findByLabelText("Minimum version")).toHaveValue("1.4.2");
    const nav = screen.getByRole("navigation", { name: "App settings sections" });
    const mobile = within(nav).getByRole("link", { name: "Mobile apps" });
    expect(mobile).toHaveAttribute("aria-current", "page");
    expect(within(nav).getByRole("link", { name: "Play Console" })).toHaveAttribute(
      "href",
      "/admin/config?tab=play",
    );
    expect(within(nav).getByRole("link", { name: "Reviews" })).toHaveAttribute(
      "href",
      "/admin/config?tab=reviews",
    );
    expect(within(nav).getByRole("link", { name: "Support" })).toHaveAttribute(
      "href",
      "/admin/config?tab=support",
    );
    for (const glyph of nav.querySelectorAll("svg")) {
      expect(glyph.getAttribute("aria-hidden")).toBe("true");
    }
    const configReads = sentTo("/admin/config/app-roadblocks");
    expect(configReads).toHaveLength(1);
    expect(configReads[0].method).toBe("GET");
    expect(configReads[0].headers.get("Authorization")).toBe("Bearer t-config");
    expect(sentRequests().some((r) => r.url.includes("/admin/play"))).toBe(false);
    expect(sentRequests().some((r) => r.url.includes("/country-codes"))).toBe(false);
  });

  it("loads support contacts and the public country list on the support tab", async () => {
    setRespond((url) => {
      if (url.endsWith("/users/me")) return jsonResponse(staffMe());
      if (url.endsWith("/admin/config/app-roadblocks")) return jsonResponse(configPayload());
      if (url.endsWith("/api/v1/country-codes")) {
        return jsonResponse([
          { dialCode: "+91", countryName: "India", iso2: "IN" },
          { dialCode: "+1", countryName: "United States", iso2: "US" },
        ]);
      }
      return jsonResponse({}, 404);
    });

    renderConfigAt("/admin/config?tab=support");

    expect(await screen.findByRole("heading", { name: "Support contacts" })).toBeTruthy();
    expect(screen.getByLabelText("Support email")).toHaveValue("help@fenzit.com");
    expect(screen.getByRole("option", { name: "US +1" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Support" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Mobile apps" })).toHaveAttribute(
      "href",
      "/admin/config",
    );
    const countries = sentRequests().filter((r) => r.url.endsWith("/api/v1/country-codes"));
    expect(countries).toHaveLength(1);
    expect(countries[0].headers.get("Authorization")).toBeNull();
    expect(sentRequests().some((r) => r.url.includes("/admin/play"))).toBe(false);
  });

  it("loads reviews with the URL filters cleaned into the server's query contract", async () => {
    setRespond((url) => {
      if (url.endsWith("/users/me")) return jsonResponse(staffMe());
      if (url.includes("/admin/play/reviews")) return jsonResponse(reviewsPayload());
      return jsonResponse({}, 404);
    });

    renderConfigAt(
      "/admin/config?tab=reviews&stars=4,oops&stars=4&unreplied=1&version=42&q=%20great%20&limit=50",
    );

    expect(await screen.findByRole("heading", { name: "Play Store reviews" })).toBeTruthy();
    expect(screen.getByText("Love it")).toBeTruthy();
    const read = sentRequests().find((r) => r.url.includes("/admin/play/reviews"));
    expect(read).toBeTruthy();
    if (read === undefined) throw new Error("missing reviews request");
    const url = new URL(read.url);
    expect(url.pathname).toBe("/api/v1/admin/play/reviews");
    expect(url.searchParams.get("stars")).toBe("4");
    expect(url.searchParams.get("replied")).toBe("false");
    expect(url.searchParams.get("versionCode")).toBe("42");
    expect(url.searchParams.get("q")).toBe("great");
    expect(url.searchParams.get("limit")).toBe("50");
    expect(read.method).toBe("GET");
    expect(read.headers.get("Authorization")).toBe("Bearer t-config");
    expect(sentTo("/admin/config/app-roadblocks")).toHaveLength(0);
  });

  it("renders the Play cards when both Play reads fail", async () => {
    setRespond((url) => {
      if (url.endsWith("/users/me")) return jsonResponse(staffMe());
      if (url.includes("/admin/play/overview") || url.includes("/admin/play/vitals")) {
        return jsonResponse({ message: "boom" }, 500);
      }
      return jsonResponse({}, 404);
    });

    renderConfigAt("/admin/config?tab=play");

    expect(await screen.findByRole("heading", { name: "Releases" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "App health" })).toBeTruthy();
    expect(screen.getAllByText("Could not load this card")).toHaveLength(4);
    expect(screen.queryByText("We could not load this tab.")).toBeNull();
    expect(sentTo("/admin/play/overview")).toHaveLength(1);
    expect(sentTo("/admin/play/vitals")).toHaveLength(1);
    expect(sentTo("/admin/play/overview")[0].headers.get("Authorization")).toBe("Bearer t-config");
    expect(sentTo("/admin/config/app-roadblocks")).toHaveLength(0);
  });

  it("shows the target tab's skeleton and marks it busy while a tab switch loads", async () => {
    let resolveReviews: (response: Response) => void = () => {};
    setRespond((url) => {
      if (url.endsWith("/users/me")) return jsonResponse(staffMe());
      if (url.endsWith("/admin/config/app-roadblocks")) return jsonResponse(configPayload());
      if (url.includes("/admin/play/reviews")) {
        return new Promise<Response>((resolve) => {
          resolveReviews = resolve;
        });
      }
      return jsonResponse({}, 404);
    });

    renderConfigAt("/admin/config");
    await screen.findByLabelText("Minimum version");

    fireEvent.click(screen.getByRole("link", { name: "Reviews" }));

    const skeleton = await screen.findByRole("status", { name: "Loading" });
    expect(skeleton.getAttribute("aria-label")).toBe("Loading");
    expect(skeleton.closest('[aria-busy="true"]')).not.toBeNull();
    expect(screen.getByRole("link", { name: "Reviews" })).toHaveAttribute("aria-current", "page");
    expect(screen.queryByLabelText("Minimum version")).toBeNull();

    await act(async () => {
      resolveReviews(jsonResponse(reviewsPayload()));
    });

    expect(await screen.findByRole("heading", { name: "Play Store reviews" })).toBeTruthy();
    expect(screen.queryByRole("status", { name: "Loading" })).toBeNull();
    expect(document.querySelector('[aria-busy="true"]')).toBeNull();
  });
});
