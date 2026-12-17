import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { routes } from "../app/routes";
import { getToastsSnapshot, resetToastsForTests } from "../components/ui/toastStore";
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

// Saving App settings and replying to a review go through the page action and
// the wire: one PUT/POST contract, field errors on 422, and exactly one toast
// for a config outcome (never for a review reply and never for invalid fields).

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

function reviewWire(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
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
    ...overrides,
  };
}

function reviewsPayload(item: Record<string, unknown> = reviewWire()): Record<string, unknown> {
  return {
    items: [item],
    nextCursor: null,
    summary: { count: 1, avgStars: 4, unreplied: 1, byStar: [0, 0, 0, 0, 1] },
    sync: { data: null, fetchedAt: new Date().toISOString(), stale: false, error: null },
  };
}

function renderConfigAt(entry: string): void {
  const router = createMemoryRouter(routes, { initialEntries: [entry] });
  render(<RouterProvider router={router} />);
}

function configResponder(
  afterFirstGet: () => Response,
  onGet?: (call: number) => Response,
): (url: string) => Response {
  let calls = 0;
  return (url) => {
    if (url.endsWith("/users/me")) return jsonResponse(staffMe());
    if (url.endsWith("/admin/config/app-roadblocks")) {
      calls += 1;
      if (calls === 1) return jsonResponse(configPayload());
      if (calls === 2) return afterFirstGet();
      return onGet ? onGet(calls) : jsonResponse(configPayload());
    }
    return jsonResponse({}, 404);
  };
}

describe("AdminConfigPage: saving config through the action", () => {
  it("sends one PUT with both platforms and support, then toasts success once", async () => {
    let configCalls = 0;
    let resolvePut: (response: Response) => void = () => {};
    const updated = configPayload({
      app: { maintenanceBanner: "Maintenance tonight", apiTimeoutMs: 30000 },
    });
    setRespond((url) => {
      if (url.endsWith("/users/me")) return jsonResponse(staffMe());
      if (url.endsWith("/admin/config/app-roadblocks")) {
        configCalls += 1;
        if (configCalls === 1) return jsonResponse(configPayload());
        if (configCalls === 2) {
          return new Promise<Response>((resolve) => {
            resolvePut = resolve;
          });
        }
        return jsonResponse(updated);
      }
      return jsonResponse({}, 404);
    });
    renderConfigAt("/admin/config");
    await screen.findByLabelText("Minimum version");
    fireEvent.change(screen.getByLabelText("Banner text"), {
      target: { value: "Maintenance tonight" },
    });

    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

    await waitFor(() =>
      expect(sentTo("/admin/config/app-roadblocks").filter((r) => r.method === "PUT")).toHaveLength(
        1,
      ),
    );
    expect(screen.getByRole("status")).toHaveTextContent("Saving your changes…");
    expect(screen.getByRole("button", { name: "Saving…" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Discard" })).toBeDisabled();
    const put = sentTo("/admin/config/app-roadblocks").find((r) => r.method === "PUT");
    if (put === undefined) throw new Error("missing config PUT");
    expect(new URL(put.url).pathname).toBe("/api/v1/admin/config/app-roadblocks");
    expect(put.headers.get("Authorization")).toBe("Bearer t-config");
    expect(put.headers.get("Content-Type")).toBe("application/json");
    expect(put.body).toEqual({
      android: configPayload().android,
      ios: configPayload().ios,
      support: { email: "help@fenzit.com", phone: "+919279230451" },
      app: { maintenanceBanner: "Maintenance tonight", apiTimeoutMs: 30000 },
    });

    await act(async () => {
      resolvePut(jsonResponse(updated));
    });
    await waitFor(() => expect(getToastsSnapshot()).toHaveLength(1));
    const toast = getToastsSnapshot()[0];
    expect(toast.tone).toBe("success");
    expect(toast.message).toBe("Saved. Installed apps pick this up on their next launch.");
    await waitFor(() => expect(configCalls).toBeGreaterThanOrEqual(3));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Save changes" })).toBeDisabled(),
    );
    expect(getToastsSnapshot()).toHaveLength(1);
    const paths = sentRequests().map((r) => new URL(r.url).pathname);
    expect(new Set(paths)).toEqual(
      new Set(["/api/v1/users/me", "/api/v1/admin/config/app-roadblocks"]),
    );
  });

  it("shows the server's 422 field error on its field and does not toast", async () => {
    setRespond(
      configResponder(() =>
        jsonResponse({ errors: { "android.message": "Server says message is bad." } }, 422),
      ),
    );
    renderConfigAt("/admin/config");
    await screen.findByLabelText("Minimum version");
    fireEvent.change(screen.getByLabelText("Update message"), {
      target: { value: "New message" },
    });

    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe("Server says message is bad.");
    expect(screen.getByLabelText("Update message")).toHaveAttribute("aria-invalid", "true");
    await act(async () => {});
    expect(getToastsSnapshot()).toHaveLength(0);
    expect(sentTo("/admin/config/app-roadblocks").filter((r) => r.method === "PUT")).toHaveLength(
      1,
    );
  });

  it("toasts the mapped server error when the save fails with 500", async () => {
    setRespond(
      configResponder(() =>
        jsonResponse({ error_code: "INTERNAL_SERVER_ERROR", message: "x" }, 500),
      ),
    );
    renderConfigAt("/admin/config");
    await screen.findByLabelText("Minimum version");
    fireEvent.change(screen.getByLabelText("Banner text"), { target: { value: "Notice" } });

    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

    await waitFor(() => expect(getToastsSnapshot()).toHaveLength(1));
    const toast = getToastsSnapshot()[0];
    expect(toast.tone).toBe("error");
    expect(toast.message).toBe("Something went wrong. Please try again in a few moments.");
  });

  it("toasts the staff-only refusal when the save is rejected with 403", async () => {
    setRespond(
      configResponder(() =>
        jsonResponse({ error_code: "FORBIDDEN", message: "Forbidden resource" }, 403),
      ),
    );
    renderConfigAt("/admin/config");
    await screen.findByLabelText("Minimum version");
    fireEvent.change(screen.getByLabelText("Banner text"), { target: { value: "Notice" } });

    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

    await waitFor(() => expect(getToastsSnapshot()).toHaveLength(1));
    const toast = getToastsSnapshot()[0];
    expect(toast.tone).toBe("error");
    expect(toast.message).toBe("Only Fenzit staff can change these settings.");
    expect(sentTo("/admin/config/app-roadblocks").filter((r) => r.method === "PUT")).toHaveLength(
      1,
    );
  });
});

describe("AdminConfigPage: replying to a review through the action", () => {
  it("posts the reply, reloads the review, and does not raise a config toast", async () => {
    let reviewsGets = 0;
    const now = new Date().toISOString();
    setRespond((url) => {
      if (url.endsWith("/users/me")) return jsonResponse(staffMe());
      if (url.includes("/admin/play/reviews/r-1/reply")) {
        return jsonResponse({ replyText: "Thanks!", replyUpdatedAt: now });
      }
      if (url.includes("/admin/play/reviews")) {
        reviewsGets += 1;
        const answered = reviewsGets > 1;
        return jsonResponse(
          reviewsPayload(
            reviewWire({
              reply_text: answered ? "Thanks!" : null,
              reply_updated_at: answered ? now : null,
            }),
          ),
        );
      }
      return jsonResponse({}, 404);
    });
    renderConfigAt("/admin/config?tab=reviews");
    expect(await screen.findByText("Love it")).toBeTruthy();
    expect(screen.getByText("Needs a reply")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Reply" }));
    fireEvent.change(screen.getByLabelText("Your reply — it is public on Google Play"), {
      target: { value: "Thanks!" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send reply" }));

    await waitFor(() =>
      expect(sentRequests().filter((r) => r.url.endsWith("/reviews/r-1/reply"))).toHaveLength(1),
    );
    const post = sentRequests().find((r) => r.url.endsWith("/reviews/r-1/reply"));
    if (post === undefined) throw new Error("missing reply POST");
    expect(post.method).toBe("POST");
    expect(new URL(post.url).pathname).toBe("/api/v1/admin/play/reviews/r-1/reply");
    expect(post.headers.get("Authorization")).toBe("Bearer t-config");
    expect(post.headers.get("Content-Type")).toBe("application/json");
    expect(post.body).toEqual({ replyText: "Thanks!" });

    expect(await screen.findByText("Thanks!")).toBeTruthy();
    await waitFor(() => expect(reviewsGets).toBeGreaterThanOrEqual(2));
    await act(async () => {});
    expect(getToastsSnapshot()).toHaveLength(0);
    expect(sentTo("/admin/config/app-roadblocks")).toHaveLength(0);
  });
});
