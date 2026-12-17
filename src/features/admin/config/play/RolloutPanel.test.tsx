import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import type { Envelope, TrackRelease, TrackRow } from "../playApi";
import { RolloutPanel } from "./RolloutPanel";

const originalShowModal = HTMLDialogElement.prototype.showModal;

beforeEach(() => {
  HTMLDialogElement.prototype.showModal = function showModal() {
    this.setAttribute("open", "");
  };
});
afterEach(() => {
  HTMLDialogElement.prototype.showModal = originalShowModal;
  cleanup();
});

const recentIso = () => new Date(Date.now() - 20_000).toISOString();

function env(
  data: TrackRow[] | null,
  overrides: Partial<Envelope<TrackRow[]>> = {},
): Envelope<TrackRow[]> {
  return {
    data,
    fetchedAt: recentIso(),
    stale: false,
    error: null,
    ...overrides,
  };
}

function release(overrides: Partial<TrackRelease> = {}): TrackRelease {
  return {
    name: "1.5.0",
    versionCodes: [150],
    status: "inProgress",
    userFraction: 0.2,
    inAppUpdatePriority: 0,
    releaseNotes: [],
    lifecycle: null,
    ...overrides,
  };
}

const prod = (r: TrackRelease) => env([{ track: "production", releases: [r] }]);

function renderPanel(tracks: Envelope<TrackRow[]>) {
  const router = createMemoryRouter(
    [{ path: "/admin/config", element: <RolloutPanel tracks={tracks} /> }],
    { initialEntries: ["/admin/config?tab=play"] },
  );
  return render(<RouterProvider router={router} />);
}

describe("RolloutPanel — calm states", () => {
  it("shows the calm message with decorative art when there is no active rollout", () => {
    const { container } = renderPanel(env(null));

    expect(screen.getByText("No staged rollout in progress")).toBeInTheDocument();
    expect(
      screen.getByText(
        "The latest production release reached everyone. New releases from CI start at 20%, and their controls appear here.",
      ),
    ).toBeInTheDocument();
    const svg = container.querySelector("svg");
    expect(svg?.getAttribute("aria-hidden")).toBe("true");
    expect(svg?.getAttribute("width")).toBe("110");
    expect(screen.queryByRole("progressbar")).toBeNull();

    cleanup();
    renderPanel(prod(release({ status: "completed", userFraction: null })));
    expect(screen.getByText("No staged rollout in progress")).toBeInTheDocument();
  });
});

describe("RolloutPanel — growing an in-progress rollout", () => {
  it("shows the share, progressbar and only larger presets", () => {
    renderPanel(prod(release({ userFraction: 0.2 })));

    const eyebrow = screen.getByText("Staged rollout");
    expect(eyebrow.nextElementSibling?.textContent).toBe("1.5.0 is with 20% of Play users");
    expect(screen.getByText("20%", { selector: '[aria-hidden="true"]' })).toBeInTheDocument();
    const bar = screen.getByRole("progressbar", { name: "Share of users who get this release" });
    expect(bar).toHaveAttribute("aria-valuemin", "0");
    expect(bar).toHaveAttribute("aria-valuemax", "100");
    expect(bar).toHaveAttribute("aria-valuenow", "20");

    const group = screen.getByRole("group", { name: "Increase to" });
    expect(within(group).getByRole("button", { name: "50%" })).toBeInTheDocument();
    expect(within(group).queryByRole("button", { name: "20%" })).toBeNull();
    expect(within(group).queryByRole("button", { name: "10%" })).toBeNull();
    expect(screen.getByRole("button", { name: "Halt rollout" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Release to everyone" })).toBeInTheDocument();
  });

  it("strips non-digits from the custom share and enables Go only above the current share", () => {
    renderPanel(prod(release({ userFraction: 0.2 })));

    const input = screen.getByLabelText("Custom share, in percent");
    const go = screen.getByRole("button", { name: "Go" });
    expect(go).toBeDisabled();

    fireEvent.change(input, { target: { value: "4a5" } });
    expect(input).toHaveValue("45");
    expect(go).toBeEnabled();

    fireEvent.change(input, { target: { value: "20" } });
    expect(go).toBeDisabled();
    fireEvent.change(input, { target: { value: "19" } });
    expect(go).toBeDisabled();
    fireEvent.change(input, { target: { value: "0" } });
    expect(go).toBeDisabled();
    fireEvent.change(input, { target: { value: "100" } });
    expect(go).toBeDisabled();
    fireEvent.change(input, { target: { value: "21" } });
    expect(go).toBeEnabled();

    fireEvent.change(input, { target: { value: "45" } });
    fireEvent.click(go);
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByRole("heading", { name: "Increase to 45%?" })).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Increase to 45%" })).toBeInTheDocument();
  });

  it("shows a build fallback name when the release has no name", () => {
    renderPanel(prod(release({ name: null, versionCodes: [150] })));

    const eyebrow = screen.getByText("Staged rollout");
    expect(eyebrow.nextElementSibling?.textContent).toBe("build 150 is with 20% of Play users");
  });
});

describe("RolloutPanel — halted rollouts", () => {
  it("offers resume presets at or above the share and hides Halt", () => {
    renderPanel(prod(release({ status: "halted", userFraction: 0.1 })));

    expect(screen.getByText("Rollout halted")).toBeInTheDocument();
    const group = screen.getByRole("group", { name: "Resume at" });
    expect(within(group).getByRole("button", { name: "10%" })).toBeInTheDocument();
    expect(within(group).getByRole("button", { name: "20%" })).toBeInTheDocument();
    expect(within(group).getByRole("button", { name: "50%" })).toBeInTheDocument();
    expect(within(group).queryByRole("button", { name: "5%" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Halt rollout" })).toBeNull();

    fireEvent.change(screen.getByLabelText("Custom share, in percent"), {
      target: { value: "10" },
    });
    const go = screen.getByRole("button", { name: "Go" });
    expect(go).toBeEnabled();
    fireEvent.click(go);
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByRole("heading", { name: "Resume at 10%?" })).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Resume at 10%" })).toBeInTheDocument();
  });
});

describe("RolloutPanel — blocked controls", () => {
  it("explains stale or failed release data and hides every control", () => {
    const rows: TrackRow[] = [{ track: "production", releases: [release()] }];
    for (const tracks of [env(rows, { stale: true }), env(rows, { error: "unavailable" })]) {
      renderPanel(tracks);
      expect(
        screen.getByText(
          "Release data is out of date. Refresh the releases before changing the rollout.",
        ),
      ).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Halt rollout" })).toBeNull();
      expect(screen.queryByRole("button", { name: "Release to everyone" })).toBeNull();
      expect(screen.queryByRole("group", { name: "Increase to" })).toBeNull();
      expect(screen.getByRole("progressbar")).toBeInTheDocument();
      cleanup();
    }
  });

  it("names the missing build number ahead of stale data", () => {
    renderPanel(
      env([{ track: "production", releases: [release({ versionCodes: [] })] }], { stale: true }),
    );

    expect(
      screen.getByText("This release has no build number, so it can't be changed here."),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(
        "Release data is out of date. Refresh the releases before changing the rollout.",
      ),
    ).toBeNull();
    expect(screen.queryByRole("button", { name: "Release to everyone" })).toBeNull();
  });
});

describe("RolloutPanel — opening the confirm dialog", () => {
  it("opens the increase, halt and complete plans and closes back to the panel", () => {
    renderPanel(prod(release({ userFraction: 0.2 })));

    fireEvent.click(screen.getByRole("button", { name: "Halt rollout" }));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByRole("heading", { name: "Halt this rollout?" })).toBeInTheDocument();
    expect(
      within(dialog).getByText(
        "No new Play users get 1.5.0 (build 150). The 20% who already have it keep it. You can resume later.",
      ),
    ).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Release to everyone" }));
    expect(
      within(screen.getByRole("dialog")).getByRole("heading", { name: "Release to everyone?" }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).toBeNull();

    const group = screen.getByRole("group", { name: "Increase to" });
    fireEvent.click(within(group).getByRole("button", { name: "50%" }));
    expect(
      within(screen.getByRole("dialog")).getByRole("heading", { name: "Increase to 50%?" }),
    ).toBeInTheDocument();
  });

  it("opens the resume plan from a halted rollout's preset", () => {
    renderPanel(prod(release({ status: "halted", userFraction: 0.1 })));

    fireEvent.click(screen.getByRole("button", { name: "20%" }));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByRole("heading", { name: "Resume at 20%?" })).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Resume at 20%" })).toBeInTheDocument();
  });

  it("does not repeat the build number in the confirm copy for a nameless release", () => {
    renderPanel(prod(release({ name: null, userFraction: 0.2 })));

    fireEvent.click(screen.getByRole("button", { name: "Halt rollout" }));
    const dialog = screen.getByRole("dialog");
    expect(dialog.getAttribute("open")).toBe("");
    const body = document.getElementById("rollout-body")?.textContent ?? "";
    expect(body).toContain("build 150");
    expect(body).not.toContain("build 150 (build 150)");
  });
});
