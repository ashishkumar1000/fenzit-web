import { afterEach, describe, expect, it } from "bun:test";
import { cleanup, render, screen, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import type { Envelope, TrackRelease, TrackRow } from "../playApi";
import { ReleasesCard } from "./ReleasesCard";

afterEach(cleanup);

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
    status: "completed",
    userFraction: null,
    inAppUpdatePriority: 0,
    releaseNotes: [],
    lifecycle: null,
    ...overrides,
  };
}

function row(track: string, releases: TrackRelease[]): TrackRow {
  return { track, releases };
}

function renderReleases(tracks: Envelope<TrackRow[]> | null) {
  const router = createMemoryRouter(
    [{ path: "/admin/config", element: <ReleasesCard tracks={tracks} index={0} /> }],
    { initialEntries: ["/admin/config?tab=play"] },
  );
  return render(<RouterProvider router={router} />);
}

describe("ReleasesCard — envelope states", () => {
  it("shows the card error state when tracks failed to load", () => {
    renderReleases(null);

    expect(screen.getByRole("region", { name: "Releases" })).toBeInTheDocument();
    expect(screen.getByText("Could not load this card")).toBeInTheDocument();
    expect(screen.queryByRole("list", { name: "Tracks" })).toBeNull();
    expect(screen.queryByText("No staged rollout in progress")).toBeNull();
  });

  it("shows the not-configured state without a track list", () => {
    renderReleases(env(null, { error: "not_configured", fetchedAt: null }));

    expect(screen.getByText("Google Play access is not set up")).toBeInTheDocument();
    expect(screen.queryByRole("list", { name: "Tracks" })).toBeNull();
  });

  it("shows the permission state when the Play account cannot read releases", () => {
    renderReleases(env(null, { error: "permission" }));

    expect(screen.getByText("The Play account can't read this")).toBeInTheDocument();
    expect(screen.queryByRole("list", { name: "Tracks" })).toBeNull();
  });
});

describe("ReleasesCard — track columns", () => {
  it("lists tracks in Play order and shows an empty track as nothing released", () => {
    renderReleases(
      env([
        row("beta", [release({ name: "1.6.0-beta", status: "draft" })]),
        row("production", [release()]),
        row("alpha", []),
      ]),
    );

    const list = screen.getByRole("list", { name: "Tracks" });
    const items = within(list).getAllByRole("listitem");
    expect(items).toHaveLength(3);
    expect(items[0].textContent).toContain("Production");
    expect(items[1].textContent).toContain("Open testing");
    expect(items[2].textContent).toContain("Closed testing");
    expect(within(items[2]).getByText("Nothing released here")).toBeInTheDocument();
  });

  it("shows the release name, build codes, pill, note, priority and multi-release count", () => {
    renderReleases(
      env([
        row("production", [
          release({
            name: "1.5.1",
            versionCodes: [150, 151],
            status: "inProgress",
            userFraction: 0.25,
            inAppUpdatePriority: 3,
            releaseNotes: [{ language: "en-US", text: "Fixes crashes" }],
          }),
          release({ name: "1.5.0", status: "completed" }),
        ]),
      ]),
    );

    const item = screen.getByRole("listitem");
    expect(within(item).getByText("1.5.1")).toBeInTheDocument();
    expect(within(item).getByText("Build 150, 151")).toBeInTheDocument();
    expect(within(item).getByText("Rolling out 25%")).toBeInTheDocument();
    expect(within(item).getByText("Fixes crashes")).toBeInTheDocument();
    expect(within(item).getByText("Update priority").nextElementSibling?.textContent).toBe("3");
    expect(within(item).getByText("Releases on track").nextElementSibling?.textContent).toBe("2");
  });

  it("uses fallbacks for an unnamed release with no builds or notes", () => {
    renderReleases(
      env([
        row("production", [
          release({
            name: null,
            versionCodes: [],
            status: "draft",
            releaseNotes: [],
          }),
        ]),
      ]),
    );

    const item = screen.getByRole("listitem");
    expect(within(item).getByText("Unnamed release")).toBeInTheDocument();
    expect(within(item).getByText("Draft")).toBeInTheDocument();
    expect(within(item).getByText("No release notes")).toBeInTheDocument();
    expect(item.textContent).not.toContain("Build ");
    expect(within(item).queryByText("Releases on track")).toBeNull();
  });

  it("puts the rollout panel above the tracks for an active production rollout", () => {
    renderReleases(
      env([
        row("production", [
          release({ name: "1.5.2", status: "halted", userFraction: 0.1, versionCodes: [152] }),
        ]),
      ]),
    );

    expect(screen.getByText("Rollout halted")).toBeInTheDocument();
    expect(screen.getByRole("progressbar")).toBeInTheDocument();
    expect(screen.getByRole("list", { name: "Tracks" })).toBeInTheDocument();
  });

  it("shows the calm rollout message when there is no active production rollout", () => {
    renderReleases(env([row("production", [release()])]));

    expect(screen.getByText("No staged rollout in progress")).toBeInTheDocument();
  });
});
