import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, mock } from "bun:test";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider, type ActionFunctionArgs } from "react-router";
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
import type { RolloutPlan } from "./RolloutDialog";
import { RolloutDialog } from "./RolloutDialog";

const originalShowModal = HTMLDialogElement.prototype.showModal;
let clock: ReturnType<typeof captureSixSecondTimer>;

beforeAll(() => useApiBase());
afterAll(() => clearApiBase());
beforeEach(() => {
  installFetchMock();
  HTMLDialogElement.prototype.showModal = function showModal() {
    this.setAttribute("open", "");
  };
  clock = captureSixSecondTimer();
});
afterEach(() => {
  clock.restore();
  HTMLDialogElement.prototype.showModal = originalShowModal;
  restoreFetchMock();
  cleanup();
});

/** Captures the 6s post-change re-sync timer so tests can run it on demand. */
function captureSixSecondTimer() {
  const realSetTimeout = window.setTimeout;
  const realClearTimeout = window.clearTimeout;
  let nextId = 1;
  const timers = new Map<number, { run: () => void; cleared: boolean }>();
  const scheduled: number[] = [];
  const delays: number[] = [];
  window.setTimeout = ((handler: TimerHandler, timeout?: number, ...args: unknown[]) => {
    if (timeout === 6000) {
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
      return;
    }
    realClearTimeout(id);
  }) as typeof window.clearTimeout;
  return {
    scheduled,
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

const plan = (overrides: Partial<RolloutPlan> = {}): RolloutPlan => ({
  action: "halt",
  from: 0.2,
  to: null,
  versionCode: 150,
  name: "1.5.0",
  halted: false,
  ...overrides,
});

async function rolloutAction({ request }: ActionFunctionArgs) {
  const form = await request.formData();
  return playActions("t-rollout", "rollout", form);
}

function renderDialog(
  value: RolloutPlan,
  options: { onClose?: ReturnType<typeof mock>; loader?: () => unknown } = {},
) {
  const onClose = options.onClose ?? mock(() => {});
  const router = createMemoryRouter(
    [
      {
        path: "/admin/config",
        element: <RolloutDialog plan={value} onClose={onClose} />,
        action: rolloutAction,
        loader: options.loader,
        HydrateFallback: () => null,
      },
    ],
    { initialEntries: ["/admin/config?tab=play"] },
  );
  render(<RouterProvider router={router} />);
  return { onClose };
}

describe("RolloutDialog — sending the change", () => {
  it("submits the plan, locks the dialog while sending and shows the done status", async () => {
    let release!: (response: Response) => void;
    setRespond(() => new Promise<Response>((resolve) => (release = resolve)));
    const { onClose } = renderDialog(plan({ action: "set_fraction", to: 0.5 }));
    const dialog = await screen.findByRole("dialog");

    fireEvent.click(screen.getByRole("button", { name: "Increase to 50%" }));

    expect(
      await within(dialog).findByRole("button", { name: "Talking to Google Play…" }),
    ).toBeDisabled();
    expect(within(dialog).getByRole("button", { name: "Cancel" })).toBeDisabled();
    const cancel = new Event("cancel", { cancelable: true });
    fireEvent(dialog, cancel);
    expect(cancel.defaultPrevented).toBe(true);
    expect((dialog as HTMLDialogElement).open).toBe(true);
    expect(clock.delays).toEqual([6000]);

    const [request] = sentRequests();
    expect(request.url).toBe(
      "https://api.test.example/api/v1/admin/play/releases/production/rollout",
    );
    expect(request.method).toBe("POST");
    expect(request.headers.get("Authorization")).toBe("Bearer t-rollout");
    expect(request.body).toEqual({
      action: "set_fraction",
      expectedVersionCode: 150,
      userFraction: 0.5,
    });

    await act(async () => {
      release(jsonResponse({ changed: true, status: "inProgress", userFraction: 0.5 }));
    });

    expect(
      await within(dialog).findByText(
        "Done. Google Play now shows this release as rolling out to 50%.",
      ),
    ).toBeInTheDocument();
    expect(within(dialog).queryByRole("button", { name: "Cancel" })).toBeNull();
    expect(within(dialog).getByRole("button", { name: "Close" })).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Close" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("omits userFraction for halt and reports when nothing changed", async () => {
    setRespond(() => jsonResponse({ changed: false, status: "halted", userFraction: 0.2 }));
    renderDialog(plan({ action: "halt" }));
    const dialog = await screen.findByRole("dialog");

    fireEvent.click(within(dialog).getByRole("button", { name: "Halt rollout" }));

    expect(
      await within(dialog).findByText("Already halted at 20% — nothing changed."),
    ).toBeInTheDocument();
    expect(sentRequests()[0].body).toEqual({ action: "halt", expectedVersionCode: 150 });
  });

  it("rechecks the route once six seconds after the change succeeds", async () => {
    let loads = 0;
    setRespond(() => jsonResponse({ changed: true, status: "halted", userFraction: 0.2 }));
    renderDialog(plan(), {
      loader: () => {
        loads += 1;
        return null;
      },
    });
    const dialog = await screen.findByRole("dialog");
    await waitFor(() => expect(loads).toBe(1));

    fireEvent.click(within(dialog).getByRole("button", { name: "Halt rollout" }));
    expect(await within(dialog).findByRole("status")).toHaveTextContent("Done.");
    // The fetcher action settles and revalidates the route once on its own.
    await waitFor(() => expect(loads).toBe(2));
    expect(clock.scheduled).toEqual([1]);

    await act(async () => {
      clock.run(1);
    });
    await waitFor(() => expect(loads).toBe(3));
    expect(sentRequests()).toHaveLength(1);
  });
});
