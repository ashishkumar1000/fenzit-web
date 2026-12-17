import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { routes } from "../app/routes";
import { writeSession } from "../services/session";
import {
  clearApiBase,
  installFetchMock,
  jsonResponse,
  restoreFetchMock,
  sentRequests,
  setRespond,
  useApiBase,
} from "../testing/fetchMock";

// The staff reports queue: a dead read keeps its retry and scene, the open
// queue renders each row's facts and photo states, and hide/dismiss post the
// chosen action with row- or page-level error mapping.

beforeAll(() => {
  useApiBase();
});

afterAll(() => {
  clearApiBase();
});

beforeEach(() => {
  installFetchMock();
  setRespond(respondDefault);
});

afterEach(() => {
  restoreFetchMock();
  window.localStorage.clear();
  cleanup();
});

function staffResponse(): Response {
  return jsonResponse({
    id: "u-staff",
    role: "platform_admin",
    name: "Ravi Staff",
    platformAdmin: true,
  });
}

function respondDefault(url: string): Response {
  if (url.endsWith("/users/me")) return staffResponse();
  if (url.includes("/admin/attachment-reports?status=open")) {
    return jsonResponse({ error_code: "INTERNAL_ERROR", message: "boom" }, 500);
  }
  return jsonResponse({});
}

function renderReports(): void {
  writeSession({ token: "tok-staff", name: "Ravi" });
  const router = createMemoryRouter(routes, { initialEntries: ["/admin/reports"] });
  render(<RouterProvider router={router} />);
}

describe("Reports: a failed read", () => {
  it("says what failed, keeps its retry, and draws the section scene", async () => {
    renderReports();

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("The report list could not load.");
    expect(screen.getByRole("button", { name: "Try Again" })).toBeEnabled();

    // The scene is decoration: no role, no text, nothing to announce.
    const card = alert.closest("section");
    if (card === null) throw new Error("the alert left its card");
    const art = card.querySelector("svg");
    expect(art).not.toBeNull();
    expect(art).toHaveAttribute("aria-hidden", "true");
    expect(art?.textContent).toBe("");
    expect(within(card).queryByRole("img")).toBeNull();
  });

  it("tries again in place, and a repeat failure keeps the card honest", async () => {
    renderReports();
    await screen.findByRole("alert");

    fireEvent.click(screen.getByRole("button", { name: "Try Again" }));
    // The revalidation lands; the read is still refused, so the same sentence
    // and an enabled retry stay (no false success, no dead end).
    const retry = await screen.findByRole("button", { name: "Try Again" });
    expect(retry).toBeEnabled();
    expect(screen.getByRole("alert")).toHaveTextContent("The report list could not load.");
  });
});

function reportRow(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: "r-1",
    jobId: "11111111-aaaa-4bbb-8ccc-1234567890ab",
    attachmentId: "a-1",
    reason: "inappropriate",
    note: "Rude sign",
    status: "open",
    photoHidden: false,
    photoUrl: "https://files.test/photo-1.jpg",
    createdAt: "2026-11-19T10:00:00+05:30",
    ...overrides,
  };
}

function serveQueue(
  rows: () => Record<string, unknown>[],
  resolve?: (url: string) => Response | Promise<Response>,
): void {
  setRespond((url) => {
    if (url.endsWith("/users/me")) return staffResponse();
    if (url.includes("/admin/attachment-reports?status=open")) return jsonResponse(rows());
    if (url.includes("/resolve") && resolve !== undefined) return resolve(url);
    if (url.includes("/resolve")) return jsonResponse({ id: "r-1", status: "hidden" });
    return jsonResponse({});
  });
}

function deferredResponse(): { promise: Promise<Response>; release: (r: Response) => void } {
  let release: (r: Response) => void = () => {};
  const promise = new Promise<Response>((resolve) => {
    release = resolve;
  });
  return { promise, release };
}

describe("Reports: the open queue", () => {
  it("renders each row's reason, note, job and photo states, with a count", async () => {
    const rows = [
      reportRow({ id: "r-1" }),
      reportRow({
        id: "r-2",
        reason: "harassment",
        note: null,
        photoUrl: "https://files.test/photo-2.jpg",
      }),
      reportRow({ id: "r-3", reason: "spam", note: null, photoUrl: null }),
      reportRow({ id: "r-4", reason: "other", note: null, photoHidden: true }),
      reportRow({ id: "r-5", reason: "mystery", note: "  " }),
    ];
    serveQueue(() => rows);
    renderReports();

    const heading = await screen.findByRole("heading", { level: 2, name: "Photo reports" });
    const card = heading.closest("section") as HTMLElement;
    expect(within(card).getByText("5")).toBeInTheDocument();

    expect(screen.getByText("Inappropriate content")).toBeInTheDocument();
    expect(screen.getByText("Harassment or abuse")).toBeInTheDocument();
    expect(screen.getByText("Spam or unrelated photo")).toBeInTheDocument();
    expect(screen.getByText("Something else")).toBeInTheDocument();
    expect(screen.getByText("Unknown reason")).toBeInTheDocument();
    expect(screen.getByText(/Rude sign/)).toBeInTheDocument();
    expect(screen.getAllByText(/Job 11111111 · reported/)).toHaveLength(5);

    const missing = screen.getByText("Photo unavailable").closest("li") as HTMLElement;
    expect(
      within(missing).getByText("The photo cannot be shown, so it cannot be hidden from here."),
    ).toBeInTheDocument();
    expect(within(missing).getByRole("button", { name: "Hide photo" })).toBeDisabled();

    const alreadyHidden = screen
      .getByText("This photo is already hidden.")
      .closest("li") as HTMLElement;
    expect(within(alreadyHidden).getByRole("button", { name: "Hide photo" })).toBeDisabled();

    const photos = screen.getAllByAltText("Reported job photo");
    expect(photos).toHaveLength(4);
    expect(photos[0]).toHaveAttribute("src", "https://files.test/photo-1.jpg");
  });

  it("says no reports are waiting when the queue is empty", async () => {
    serveQueue(() => []);
    renderReports();
    expect(
      await screen.findByText("No reports are waiting. New reports appear here."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("listitem")).toBeNull();
    const card = screen
      .getByRole("heading", { level: 2, name: "Photo reports" })
      .closest("section") as HTMLElement;
    expect(within(card).getByText("0")).toBeInTheDocument();
  });

  it("turns a broken photo into the unavailable tile and cannot hide it", async () => {
    serveQueue(() => [reportRow()]);
    renderReports();
    const photo = await screen.findByAltText("Reported job photo");
    fireEvent.error(photo);
    expect(screen.getByText("Photo unavailable")).toBeInTheDocument();
    const row = screen.getByText("Photo unavailable").closest("li") as HTMLElement;
    expect(within(row).getByRole("button", { name: "Hide photo" })).toBeDisabled();
    expect(
      within(row).getByText("The photo cannot be shown, so it cannot be hidden from here."),
    ).toBeInTheDocument();
  });
});

describe("Reports: hiding and dismissing", () => {
  it("asks before hiding, can cancel, then posts the chosen report to resolve", async () => {
    const pending = deferredResponse();
    serveQueue(
      () => [reportRow()],
      () => pending.promise,
    );
    renderReports();
    const hide = await screen.findByRole("button", { name: "Hide photo" });
    fireEvent.click(hide);
    expect(
      screen.getByText(
        "Hiding removes the photo from the job and the app. This page cannot undo it.",
      ),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.getByRole("button", { name: "Hide photo" })).toBeEnabled();

    fireEvent.click(screen.getByRole("button", { name: "Hide photo" }));
    fireEvent.click(screen.getByRole("button", { name: "Yes, hide photo" }));
    await waitFor(() => {
      const posts = sentRequests().filter((r) => r.method === "POST" && r.url.includes("/resolve"));
      expect(posts).toHaveLength(1);
      expect(posts[0].url).toContain("/api/v1/admin/attachment-reports/r-1/resolve");
      expect(posts[0].body).toEqual({ action: "hide" });
      expect(posts[0].headers.get("authorization")).toBe("Bearer tok-staff");
      expect(posts[0].headers.get("content-type")).toBe("application/json");
    });
    await waitFor(() => expect(screen.getByRole("button", { name: "Hiding…" })).toBeDisabled());
    expect(screen.getByRole("button", { name: "Working…" })).toBeDisabled();
    pending.release(jsonResponse({ id: "r-1", status: "hidden" }));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Yes, hide photo" })).toBeEnabled(),
    );
  });

  it("dismisses a report with a dismiss POST and keeps the row on screen while busy", async () => {
    const pending = deferredResponse();
    serveQueue(
      () => [reportRow()],
      () => pending.promise,
    );
    renderReports();
    await screen.findByText("Inappropriate content");
    fireEvent.click(screen.getByRole("button", { name: "Dismiss report" }));
    await waitFor(() => {
      const post = sentRequests().find((r) => r.method === "POST" && r.url.includes("/resolve"));
      expect(post?.body).toEqual({ action: "dismiss" });
    });
    expect(screen.getByRole("button", { name: "Working…" })).toBeDisabled();
    pending.release(jsonResponse({ id: "r-1", status: "dismissed" }));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Dismiss report" })).toBeEnabled(),
    );
  });

  it("shows a failed resolve on its own row, using the error_code copy", async () => {
    let gets = 0;
    serveQueue(
      () => {
        gets += 1;
        return [reportRow()];
      },
      () => jsonResponse({ error_code: "REPORT_ALREADY_RESOLVED", message: "taken" }, 409),
    );
    renderReports();
    const row = (await screen.findByText("Inappropriate content")).closest("li") as HTMLElement;
    fireEvent.click(within(row).getByRole("button", { name: "Dismiss report" }));
    const alert = await within(row).findByRole("alert");
    expect(alert).toHaveTextContent(
      "Someone already handled this report. The list has been refreshed.",
    );
    expect(screen.getAllByRole("alert")).toHaveLength(1);
    expect(gets).toBeGreaterThanOrEqual(2);
  });

  it("shows the failed resolve at page level when the row has left the queue", async () => {
    let gets = 0;
    serveQueue(
      () => {
        gets += 1;
        return gets === 1 ? [reportRow()] : [];
      },
      () => jsonResponse({ error_code: "REPORT_ALREADY_RESOLVED", message: "taken" }, 409),
    );
    renderReports();
    const row = (await screen.findByText("Inappropriate content")).closest("li") as HTMLElement;
    fireEvent.click(within(row).getByRole("button", { name: "Dismiss report" }));
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(
      "Someone already handled this report. The list has been refreshed.",
    );
    expect(
      screen.getByText("No reports are waiting. New reports appear here."),
    ).toBeInTheDocument();
  });
});
