import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, mock } from "bun:test";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { fmtIstDay } from "../admin/format";
import { clearSession, writeSession } from "../../services/session";
import {
  clearApiBase,
  installFetchMock,
  jsonResponse,
  restoreFetchMock,
  sentTo,
  setRespond,
  useApiBase,
} from "../../testing/fetchMock";
import { TrialWelcomeDialog } from "./TrialWelcomeDialog";

// The one-time welcome. It records the sighting on mount, not on dismiss, so a
// force-quit or a second device cannot bring it back; a failed save stays
// recoverable and is retried when the owner leaves the card.

const ENDS_AT = "2027-05-30T00:00:00.000Z";
const SEEN_PATH = "/users/me/trial-welcome-seen";

beforeAll(() => useApiBase());
afterAll(() => clearApiBase());

beforeEach(() => {
  installFetchMock();
  writeSession({ token: "t-welcome", name: "Ravi Kumar" });
  setRespond((url) =>
    url.endsWith(SEEN_PATH) ? jsonResponse({ welcomeSeen: true }) : jsonResponse({}, 404),
  );
});

afterEach(() => {
  restoreFetchMock();
  clearSession();
  window.localStorage.clear();
  cleanup();
});

function renderWelcome(onDismiss = mock(() => {})) {
  // The card calls useRevalidator, so it needs a data router, exactly as the
  // console provides at runtime.
  const router = createMemoryRouter(
    [
      {
        path: "/admin",
        element: <TrialWelcomeDialog endsAt={ENDS_AT} onDismiss={onDismiss} />,
      },
    ],
    { initialEntries: ["/admin"] },
  );
  render(<RouterProvider router={router} />);
  return { onDismiss, router };
}

function seenPosts() {
  return sentTo(SEEN_PATH);
}

/** The save's revalidation lands after the response; flush it inside act so
 *  the router update does not warn from outside the test. */
async function flushRouterUpdate(): Promise<void> {
  await act(async () => {});
}

describe("TrialWelcomeDialog: recording the one-time sighting", () => {
  it("records the welcome as seen once, on mount, before any dismiss", async () => {
    renderWelcome();

    await waitFor(() => expect(seenPosts()).toHaveLength(1));
    await flushRouterUpdate();
    const [post] = seenPosts();
    expect(post.method).toBe("POST");
    expect(post.headers.get("Authorization")).toBe("Bearer t-welcome");
  });

  it("does not record a second sighting when the owner dismisses after a save", async () => {
    const { onDismiss } = renderWelcome();
    await waitFor(() => expect(seenPosts()).toHaveLength(1));
    await flushRouterUpdate();

    fireEvent.click(screen.getByRole("button", { name: /Start exploring/ }));

    expect(onDismiss).toHaveBeenCalledTimes(1);
    expect(seenPosts()).toHaveLength(1);
  });

  it("keeps the card usable when the save fails, then retries on dismiss", async () => {
    setRespond((url) =>
      url.endsWith(SEEN_PATH)
        ? jsonResponse({ error_code: "INTERNAL", message: "nope" }, 500)
        : jsonResponse({}, 404),
    );
    const { onDismiss } = renderWelcome();

    expect(
      await screen.findByText("We could not save this just now. It will be tried again."),
    ).toBeInTheDocument();
    await flushRouterUpdate();
    expect(seenPosts()).toHaveLength(1);

    // The next attempt succeeds; dismissing is what starts it.
    setRespond((url) =>
      url.endsWith(SEEN_PATH) ? jsonResponse({ welcomeSeen: true }) : jsonResponse({}, 404),
    );
    fireEvent.click(screen.getByRole("button", { name: /Start exploring/ }));

    await waitFor(() => expect(seenPosts()).toHaveLength(2));
    await flushRouterUpdate();
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});

describe("TrialWelcomeDialog: dismissing with Escape", () => {
  it("calls onDismiss through the cancel event and does not post a second sighting", async () => {
    const { onDismiss } = renderWelcome();
    await waitFor(() => expect(seenPosts()).toHaveLength(1));
    await flushRouterUpdate();
    const dialog = screen.getByRole("dialog", { name: "Welcome to full access, on us." });

    const notPrevented = dialog.dispatchEvent(new Event("cancel", { cancelable: true }));

    expect(notPrevented).toBe(false);
    expect(onDismiss).toHaveBeenCalledTimes(1);
    expect(seenPosts()).toHaveLength(1);
    await flushRouterUpdate();
  });
});

describe("TrialWelcomeDialog: the copy", () => {
  it("says 180 days, names the trial end date and never falls back to 90 days", async () => {
    renderWelcome();
    // Let the mount save and its revalidation settle before asserting copy.
    await waitFor(() => expect(seenPosts()).toHaveLength(1));
    await flushRouterUpdate();

    expect(screen.getByText("180 days free")).toBeInTheDocument();
    expect(
      screen.getByText(
        "Every feature. Your whole team. No card needed. Your 180-day trial is already running.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByText("Trial ends")).toBeInTheDocument();
    expect(screen.getByText(fmtIstDay(ENDS_AT))).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Welcome to full access, on us." }),
    ).toBeInTheDocument();

    const copy = document.body.textContent ?? "";
    expect(copy).not.toMatch(/90[\s-]?days?/i);
    expect(copy).not.toMatch(/\b3[\s-]?months?\b/i);
  });
});
