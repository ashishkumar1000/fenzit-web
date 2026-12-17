import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { useState } from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import {
  createMemoryRouter,
  RouterProvider,
  type ActionFunctionArgs,
  type LoaderFunctionArgs,
} from "react-router";
import {
  clearApiBase,
  installFetchMock,
  jsonResponse,
  restoreFetchMock,
  sentRequests,
  setRespond,
  useApiBase,
} from "../../../../testing/fetchMock";
import { playActions } from "../playActions";
import type { SyncKind } from "../playApi";
import { SyncStamp } from "./SyncStamp";

let clock: ReturnType<typeof captureRecheckTimers>;

beforeAll(() => useApiBase());
afterAll(() => clearApiBase());
beforeEach(() => {
  installFetchMock();
  clock = captureRecheckTimers();
});
afterEach(() => {
  clock.restore();
  restoreFetchMock();
  cleanup();
});

/** Captures the 8s and 20s post-refresh rechecks so tests run them on demand. */
function captureRecheckTimers() {
  const realSetTimeout = window.setTimeout;
  const realClearTimeout = window.clearTimeout;
  let nextId = 1;
  const timers = new Map<number, { run: () => void; cleared: boolean }>();
  const scheduled: number[] = [];
  const cleared: number[] = [];
  const delays: number[] = [];
  window.setTimeout = ((handler: TimerHandler, timeout?: number, ...args: unknown[]) => {
    if (timeout === 8000 || timeout === 20_000) {
      const id = nextId++;
      delays.push(timeout);
      scheduled.push(id);
      timers.set(id, {
        cleared: false,
        run: () => {
          if (typeof handler === "function") handler(...args);
        },
      });
      return id as unknown as number;
    }
    return realSetTimeout(handler, timeout, ...args);
  }) as typeof window.setTimeout;
  window.clearTimeout = ((id?: number) => {
    if (typeof id === "number" && timers.has(id)) {
      timers.get(id)!.cleared = true;
      cleared.push(id);
      return;
    }
    realClearTimeout(id);
  }) as typeof window.clearTimeout;
  return {
    scheduled,
    cleared,
    delays,
    run(id: number) {
      const timer = timers.get(id);
      if (!timer || timer.cleared) return;
      timer.cleared = true;
      timer.run();
    },
    restore() {
      window.setTimeout = realSetTimeout;
      window.clearTimeout = realClearTimeout;
    },
  };
}

async function refreshAction({ request }: ActionFunctionArgs) {
  const form = await request.formData();
  return playActions("t-sync", "refresh", form);
}

const recentIso = (minutesAgo = 0) =>
  new Date(Date.now() - minutesAgo * 60_000 - 10_000).toISOString();

function renderStamp(
  props: { fetchedAt: string | null; stale?: boolean; kinds?: SyncKind[] },
  options: { action?: typeof refreshAction; loader?: (args: LoaderFunctionArgs) => unknown } = {},
) {
  const router = createMemoryRouter(
    [
      {
        path: "/admin/config",
        element: (
          <SyncStamp
            fetchedAt={props.fetchedAt}
            stale={props.stale ?? false}
            kinds={props.kinds ?? ["tracks", "reviews"]}
          />
        ),
        action: options.action ?? refreshAction,
        loader: options.loader,
        HydrateFallback: () => null,
      },
    ],
    { initialEntries: ["/admin/config?tab=play"] },
  );
  render(<RouterProvider router={router} />);
  return router;
}

describe("SyncStamp — the stamp", () => {
  it("says Not synced yet with an enabled Refresh when there is no timestamp", async () => {
    renderStamp({ fetchedAt: null });

    expect(await screen.findByText("Not synced yet")).toBeInTheDocument();
    const button = screen.getByRole("button", { name: "Refresh from Google Play" });
    expect(button).toBeEnabled();
    expect(button.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
    expect(screen.getByRole("status")).toHaveAttribute("aria-live", "polite");
  });

  it("shows how long ago the data was synced", async () => {
    renderStamp({ fetchedAt: recentIso(5) });

    expect(await screen.findByText("Synced 5 min ago")).toBeInTheDocument();
  });

  it("marks stale data as possibly out of date", async () => {
    renderStamp({ fetchedAt: recentIso(3), stale: true });

    expect(await screen.findByText("Synced 3 min ago · may be out of date")).toBeInTheDocument();
  });

  it("shows the newest time once a newer fetchedAt lands", async () => {
    function Harness() {
      const [fetchedAt, setFetchedAt] = useState(recentIso(5));
      return (
        <div>
          <SyncStamp fetchedAt={fetchedAt} stale={false} kinds={["tracks"]} />
          <button type="button" onClick={() => setFetchedAt(recentIso(0))}>
            Newer sync
          </button>
        </div>
      );
    }
    const router = createMemoryRouter(
      [{ path: "/admin/config", element: <Harness />, action: refreshAction }],
      { initialEntries: ["/admin/config?tab=play"] },
    );
    render(<RouterProvider router={router} />);

    expect(await screen.findByText("Synced 5 min ago")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Refresh from Google Play" }));
    expect(await screen.findByText("Syncing with Google Play…")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Refreshing from Google Play" })).toBeDisabled();
    await waitFor(() => expect(sentRequests()).toHaveLength(1));

    // A newer fetchedAt lands before the 8s/20s rechecks run; syncing must clear immediately.
    fireEvent.click(screen.getByRole("button", { name: "Newer sync" }));
    expect(await screen.findByText("Synced just now")).toBeInTheDocument();
    expect(screen.queryByText("Syncing with Google Play…")).toBeNull();
    expect(screen.getByRole("button", { name: "Refresh from Google Play" })).toBeEnabled();
  });
});

describe("SyncStamp — Refresh behaviour", () => {
  it("posts the card's kinds and says Syncing while the refresh is in flight", async () => {
    let release!: (response: Response) => void;
    setRespond(() => new Promise<Response>((resolve) => (release = resolve)));
    renderStamp({ fetchedAt: recentIso(2), stale: true, kinds: ["tracks", "reviews"] });

    fireEvent.click(await screen.findByRole("button", { name: "Refresh from Google Play" }));

    expect(await screen.findByText("Syncing with Google Play…")).toBeInTheDocument();
    const disabled = screen.getByRole("button", { name: "Refreshing from Google Play" });
    expect(disabled).toBeDisabled();
    expect(screen.getByRole("status").textContent).not.toContain("may be out of date");
    expect(clock.delays).toEqual([8000, 20_000]);
    const [request] = sentRequests();
    expect(request.url).toBe("https://api.test.example/api/v1/admin/play/refresh");
    expect(request.method).toBe("POST");
    expect(request.headers.get("Authorization")).toBe("Bearer t-sync");
    expect(request.body).toEqual({ kinds: ["tracks", "reviews"] });

    await act(async () => {
      release(jsonResponse({ started: ["tracks"], skipped: ["reviews"] }));
    });
    // Started work means this is not "already refreshed in the last 10 minutes".
    expect(screen.queryByText("Refreshed in the last 10 minutes")).toBeNull();
  });

  it("says the data was refreshed already when every kind was skipped", async () => {
    setRespond(() => jsonResponse({ started: [], skipped: ["tracks", "reviews"] }));
    renderStamp({ fetchedAt: recentIso(2) });

    fireEvent.click(await screen.findByRole("button", { name: "Refresh from Google Play" }));

    expect(await screen.findByText("Refreshed in the last 10 minutes")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Refresh from Google Play" })).toBeEnabled();
  });

  it("rechecks the route after 8s and 20s and stops syncing after the last recheck", async () => {
    let loads = 0;
    setRespond(() => jsonResponse({ started: ["tracks"], skipped: ["reviews"] }));
    renderStamp(
      { fetchedAt: recentIso(2) },
      {
        loader: () => {
          loads += 1;
          return null;
        },
      },
    );
    await waitFor(() => expect(loads).toBe(1));

    fireEvent.click(await screen.findByRole("button", { name: "Refresh from Google Play" }));
    await waitFor(() => expect(screen.getByText("Syncing with Google Play…")).toBeInTheDocument());
    await waitFor(() => expect(sentRequests()).toHaveLength(1));
    // The fetcher submission itself revalidates the route after its action settles.
    await waitFor(() => expect(loads).toBe(2));
    expect(clock.scheduled).toEqual([1, 2]);

    await act(async () => {
      clock.run(1);
    });
    await waitFor(() => expect(loads).toBe(3));
    expect(screen.getByText("Syncing with Google Play…")).toBeInTheDocument();

    await act(async () => {
      clock.run(2);
    });
    await waitFor(() => expect(loads).toBe(4));
    expect(await screen.findByRole("button", { name: "Refresh from Google Play" })).toBeEnabled();
    expect(screen.getByRole("status").textContent).toContain("Synced 2 min ago");
  });

  it("clears the previous recheck timers when Refresh is pressed again", async () => {
    setRespond(() => jsonResponse({ started: [], skipped: ["tracks", "reviews"] }));
    renderStamp({ fetchedAt: recentIso(2) });

    fireEvent.click(await screen.findByRole("button", { name: "Refresh from Google Play" }));
    await screen.findByText("Refreshed in the last 10 minutes");
    fireEvent.click(screen.getByRole("button", { name: "Refresh from Google Play" }));
    await waitFor(() => expect(sentRequests()).toHaveLength(2));

    expect(clock.cleared).toEqual([1, 2]);
    expect(clock.scheduled).toEqual([1, 2, 3, 4]);
  });

  it("clears pending rechecks on unmount so no stale route reload fires later", async () => {
    let loads = 0;
    setRespond(() => jsonResponse({ started: ["tracks"], skipped: [] }));
    renderStamp(
      { fetchedAt: recentIso(2) },
      {
        loader: () => {
          loads += 1;
          return null;
        },
      },
    );
    await waitFor(() => expect(loads).toBe(1));
    fireEvent.click(await screen.findByRole("button", { name: "Refresh from Google Play" }));
    await waitFor(() => expect(sentRequests()).toHaveLength(1));
    await waitFor(() => expect(loads).toBe(2));
    expect(clock.scheduled).toEqual([1, 2]);

    cleanup();
    expect(clock.cleared).toEqual([1, 2]);
    act(() => {
      clock.run(1);
      clock.run(2);
    });
    expect(loads).toBe(2);
  });

  it("shows the refresh error message instead of staying in the syncing state", async () => {
    setRespond(() => jsonResponse({ error_code: "INTERNAL" }, 500));
    renderStamp({ fetchedAt: recentIso(2) });

    fireEvent.click(await screen.findByRole("button", { name: "Refresh from Google Play" }));

    expect(
      await screen.findByText("Something went wrong. Please try again in a few moments."),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Refresh from Google Play" })).toBeEnabled();
  });
});
