import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, mock } from "bun:test";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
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
  const cleared: number[] = [];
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
      if (!timers.get(id)!.cleared) cleared.push(id);
      timers.get(id)!.cleared = true;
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

function renderDialog(value: RolloutPlan, onClose = mock(() => {})) {
  const router = createMemoryRouter(
    [
      {
        path: "/admin/config",
        element: <RolloutDialog plan={value} onClose={onClose} />,
        action: rolloutAction,
        HydrateFallback: () => null,
      },
    ],
    { initialEntries: ["/admin/config?tab=play"] },
  );
  render(<RouterProvider router={router} />);
  return { onClose };
}

describe("RolloutDialog — the confirmation copy", () => {
  it("spells out a halt and keeps the current share clear", async () => {
    renderDialog(plan({ action: "halt" }));
    const dialog = await screen.findByRole("dialog");

    expect(within(dialog).getByRole("heading", { name: "Halt this rollout?" })).toBeInTheDocument();
    expect(
      within(dialog).getByText(
        "No new Play users get 1.5.0 (build 150). The 20% who already have it keep it. You can resume later.",
      ),
    ).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Halt rollout" })).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Cancel" })).toBeInTheDocument();
  });

  it("explains a complete release with and without lifting a halt", async () => {
    renderDialog(plan({ action: "complete" }));
    let dialog = await screen.findByRole("dialog");
    expect(
      within(dialog).getByText(
        "Every Play user gets 1.5.0 (build 150). This can't be undone from here.",
      ),
    ).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Release to 100%" })).toBeInTheDocument();

    cleanup();
    renderDialog(plan({ action: "complete", halted: true }));
    dialog = await screen.findByRole("dialog");
    expect(
      within(dialog).getByText(
        "Every Play user gets 1.5.0 (build 150), and the halt is lifted. This can't be undone from here.",
      ),
    ).toBeInTheDocument();
  });

  it("explains a resume and an increase with the share in title and confirm", async () => {
    renderDialog(plan({ action: "resume", to: 0.5 }));
    let dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByRole("heading", { name: "Resume at 50%?" })).toBeInTheDocument();
    expect(
      within(dialog).getByText(
        "1.5.0 (build 150) starts reaching Play users again, up to 50% of them.",
      ),
    ).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Resume at 50%" })).toBeInTheDocument();

    cleanup();
    renderDialog(plan({ action: "set_fraction", to: 0.5 }));
    dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByRole("heading", { name: "Increase to 50%?" })).toBeInTheDocument();
    expect(
      within(dialog).getByText(
        "20% → 50% of Play users get 1.5.0 (build 150). A share can only grow, not shrink.",
      ),
    ).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Increase to 50%" })).toBeInTheDocument();
  });

  it("is a labelled and described modal dialog", async () => {
    renderDialog(plan());
    const dialog = await screen.findByRole("dialog");

    expect(dialog.getAttribute("open")).toBe("");
    const title = document.getElementById(dialog.getAttribute("aria-labelledby") ?? "");
    expect(title?.textContent).toBe("Halt this rollout?");
    const body = document.getElementById(dialog.getAttribute("aria-describedby") ?? "");
    expect(body?.textContent).toContain("No new Play users get 1.5.0");
  });
});

describe("RolloutDialog — closing", () => {
  it("closes on Cancel and reports the close", async () => {
    const { onClose } = renderDialog(plan());
    const dialog = await screen.findByRole("dialog");

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    expect(onClose).toHaveBeenCalledTimes(1);
    expect((dialog as HTMLDialogElement).open).toBe(false);
  });

  it("closes on Escape (cancel event) when idle", async () => {
    const { onClose } = renderDialog(plan());
    const dialog = await screen.findByRole("dialog");

    fireEvent(dialog, new Event("cancel", { cancelable: true }));

    expect(onClose).toHaveBeenCalledTimes(1);
    expect((dialog as HTMLDialogElement).open).toBe(false);
  });
});

describe("RolloutDialog — outcomes", () => {
  it("reports the status Google Play returns for every known state", async () => {
    const cases = [
      ["completed", "Done. Google Play now shows this release as live for everyone."],
      ["halted", "Done. Google Play now shows this release as halted at 10%."],
      ["inProgress", "Done. Google Play now shows this release as rolling out to 10%."],
      ["paused", "Done. Google Play now shows this release as paused."],
    ] as const;
    for (const [status, expected] of cases) {
      setRespond(() => jsonResponse({ changed: true, status, userFraction: 0.1 }));
      renderDialog(plan());
      const dialog = await screen.findByRole("dialog");
      fireEvent.click(within(dialog).getByRole("button", { name: "Halt rollout" }));
      expect(await within(dialog).findByText(expected)).toBeInTheDocument();
      cleanup();
    }
  });

  it("shows a refusal as an alert and keeps the dialog open for a retry", async () => {
    setRespond(() => jsonResponse({ error_code: "ROLLOUT_STALE" }, 409));
    renderDialog(plan({ action: "set_fraction", to: 0.5 }));
    const dialog = await screen.findByRole("dialog");

    fireEvent.click(within(dialog).getByRole("button", { name: "Increase to 50%" }));

    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "The rollout changed since this page loaded. The releases are refreshing — check them and try again.",
    );
    expect(clock.delays).toEqual([6000]);
    expect(within(dialog).getByRole("button", { name: "Cancel" })).toBeEnabled();
    expect(within(dialog).getByRole("button", { name: "Increase to 50%" })).toBeEnabled();

    setRespond(() => jsonResponse({ changed: true, status: "inProgress", userFraction: 0.5 }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Increase to 50%" }));
    expect(
      await within(dialog).findByText(
        "Done. Google Play now shows this release as rolling out to 50%.",
      ),
    ).toBeInTheDocument();
    expect(clock.delays).toEqual([6000, 6000]);
    expect(sentRequests()).toHaveLength(2);
  });

  it("clears the pending re-sync timer on unmount so it cannot reload another page", async () => {
    setRespond(() => jsonResponse({ changed: true, status: "halted", userFraction: 0.1 }));
    renderDialog(plan());
    const dialog = await screen.findByRole("dialog");

    fireEvent.click(within(dialog).getByRole("button", { name: "Halt rollout" }));
    expect(
      await within(dialog).findByText("Done. Google Play now shows this release as halted at 10%."),
    ).toBeInTheDocument();
    expect(clock.scheduled).toEqual([1]);
    expect(clock.delays).toEqual([6000]);

    cleanup();
    expect(clock.cleared).toEqual([1]);
    expect(() => clock.run(1)).not.toThrow();
  });
});
