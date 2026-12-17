import { afterEach, describe, expect, it } from "bun:test";
import { cleanup, render, screen, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import type { Part } from "../configLoaders";
import type {
  AnomalyRow,
  Envelope,
  IssueRow,
  ListingPayload,
  PlayOverview,
  PlayVitals,
  TrackRow,
} from "../playApi";
import { PlayTab } from "./PlayTab";

afterEach(cleanup);

const recentIso = () => new Date(Date.now() - 20_000).toISOString();

function env<T>(data: T | null, overrides: Partial<Envelope<T>> = {}): Envelope<T> {
  return {
    data,
    fetchedAt: recentIso(),
    stale: false,
    error: null,
    ...overrides,
  };
}

function overviewData(overrides: Partial<PlayOverview> = {}): PlayOverview {
  return {
    tracks: env([
      {
        track: "production",
        releases: [
          {
            name: "1.5.0",
            versionCodes: [150],
            status: "completed",
            userFraction: null,
            inAppUpdatePriority: 2,
            releaseNotes: [{ language: "en-US", text: "Faster sync" }],
            lifecycle: null,
          },
        ],
      },
    ]),
    listing: env({
      defaultLanguage: "en-IN",
      contactEmail: "help@fenzit.com",
      contactWebsite: "https://fenzit.com/app",
      listings: [{ language: "en-IN", title: "Fenzit", shortDescription: "Hiring made simple" }],
      countries: 12,
    }),
    anomalies: env([]),
    ...overrides,
  };
}

function vitalsData(overrides: Partial<PlayVitals> = {}): PlayVitals {
  return {
    vitals: env({
      crash: {
        daily: [
          {
            date: "2026-12-16",
            rate: 0.01,
            rawRate: 0.01,
            rate28d: 0.01,
            users: 1200,
          },
        ],
        byVersion: [],
      },
      anr: {
        daily: [
          {
            date: "2026-12-16",
            rate: 0.002,
            rawRate: 0.002,
            rate28d: 0.002,
            users: 1200,
          },
        ],
        byVersion: [],
      },
      slowStart: 0.023,
      slowRendering: 0.005,
    }),
    issues: env([]),
    thresholds: { crash: 0.0109, anr: 0.0047 },
    ...overrides,
  };
}

const ok = <T,>(value: T): Part<T> => ({ ok: true, value });
const failed = <T,>(): Part<T> => ({ ok: false });

function renderTab(overview: Part<PlayOverview>, vitals: Part<PlayVitals>) {
  const router = createMemoryRouter(
    [{ path: "/admin/config", element: <PlayTab overview={overview} vitals={vitals} /> }],
    { initialEntries: ["/admin/config?tab=play"] },
  );
  return render(<RouterProvider router={router} />);
}

const refreshButtons = () => screen.queryAllByRole("button", { name: "Refresh from Google Play" });

describe("PlayTab — both endpoints loaded", () => {
  it("lays out the four cards with their copy and each body's data", () => {
    renderTab(ok(overviewData()), ok(vitalsData()));

    for (const name of ["Releases", "App health", "Top issues", "Store listing"]) {
      expect(screen.getByRole("region", { name })).toBeInTheDocument();
    }
    expect(
      screen.getByText("What each Google Play track is serving right now"),
    ).toBeInTheDocument();
    expect(screen.getByText("Android vitals from Google Play, user-perceived")).toBeInTheDocument();
    expect(
      screen.getByText("Crashes and freezes hitting the most users, last 7 days"),
    ).toBeInTheDocument();
    expect(screen.getByText("What people see on the Play Store")).toBeInTheDocument();
    expect(screen.getByText("1.5.0")).toBeInTheDocument();
    expect(screen.getByText("Faster sync")).toBeInTheDocument();
    expect(screen.getByText("Fenzit")).toBeInTheDocument();
    expect(screen.getByText("Hiring made simple")).toBeInTheDocument();
    expect(screen.getByText("No crash or freeze clusters in the last 7 days.")).toBeInTheDocument();
    expect(screen.getByText("Crash rate")).toBeInTheDocument();
    expect(refreshButtons()).toHaveLength(4);
  });

  it("shows the anomaly banner only when Google Play flagged at least one spike", () => {
    renderTab(
      ok(
        overviewData({
          anomalies: env([
            {
              metricSet: "anrRateMetricSet",
              metric: "anrRate",
              value: 0.01,
              startDate: "2026-12-01T00:00:00.000Z",
            },
          ]),
        }),
      ),
      ok(vitalsData()),
    );

    expect(screen.getByRole("status", { name: "Spikes Google Play detected" })).toBeInTheDocument();
    expect(screen.getByText("ANR rate jumped from 1 Dec 2026.")).toBeInTheDocument();

    cleanup();
    renderTab(ok(overviewData({ anomalies: env([]) })), ok(vitalsData()));
    expect(screen.queryByRole("status", { name: "Spikes Google Play detected" })).toBeNull();

    cleanup();
    renderTab(ok(overviewData({ anomalies: env<AnomalyRow[]>(null) })), ok(vitalsData()));
    expect(screen.queryByRole("status", { name: "Spikes Google Play detected" })).toBeNull();
  });

  it("keeps the card body out when its envelope carries no data", () => {
    const overview = overviewData({
      listing: env<ListingPayload>(null, { error: "permission" }),
    });
    const vitals = vitalsData({
      vitals: { ...vitalsData().vitals, data: null },
    });
    renderTab(ok(overview), ok(vitals));

    expect(screen.getByText("The Play account can't read this")).toBeInTheDocument();
    expect(screen.queryByText("Fenzit")).toBeNull();
    expect(screen.queryByText("Crash rate")).toBeNull();
  });
});

describe("PlayTab — one endpoint failed", () => {
  it("fails only the overview cards and keeps the health and issue cards", () => {
    renderTab(failed<PlayOverview>(), ok(vitalsData()));

    expect(screen.getAllByText("Could not load this card")).toHaveLength(2);
    expect(screen.getByRole("region", { name: "Releases" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Store listing" })).toBeInTheDocument();
    expect(screen.queryByText("1.5.0")).toBeNull();
    expect(screen.queryByText("Fenzit")).toBeNull();
    expect(screen.getByText("Crash rate")).toBeInTheDocument();
    expect(screen.getByText("No crash or freeze clusters in the last 7 days.")).toBeInTheDocument();
    expect(refreshButtons()).toHaveLength(2);
  });

  it("fails only the vitals cards and keeps the overview cards", () => {
    renderTab(ok(overviewData()), failed<PlayVitals>());

    expect(screen.getAllByText("Could not load this card")).toHaveLength(2);
    expect(screen.queryByText("Crash rate")).toBeNull();
    expect(screen.queryByText("No crash or freeze clusters in the last 7 days.")).toBeNull();
    expect(screen.getByText("1.5.0")).toBeInTheDocument();
    expect(screen.getByText("Fenzit")).toBeInTheDocument();
    expect(refreshButtons()).toHaveLength(2);
  });

  it("shows all four cards as failed when both endpoints failed", () => {
    renderTab(failed<PlayOverview>(), failed<PlayVitals>());

    expect(screen.getAllByText("Could not load this card")).toHaveLength(4);
    expect(refreshButtons()).toHaveLength(0);
    expect(screen.queryByRole("status", { name: "Spikes Google Play detected" })).toBeNull();
  });
});

describe("PlayTab — per-envelope configuration", () => {
  it("shows the not-configured state without a stamp while other cards keep theirs", () => {
    const overview = overviewData({
      tracks: env<TrackRow[]>(null, { error: "not_configured", fetchedAt: null }),
    });
    renderTab(ok(overview), ok(vitalsData()));

    const releases = screen.getByRole("region", { name: "Releases" });
    expect(within(releases).getByText("Google Play access is not set up")).toBeInTheDocument();
    expect(within(releases).queryByRole("button", { name: "Refresh from Google Play" })).toBeNull();
    expect(refreshButtons()).toHaveLength(3);
    expect(within(releases).queryByRole("list", { name: "Tracks" })).toBeNull();
  });

  it("shows the locked issue state without rendering the issues body", () => {
    const vitals = vitalsData({
      issues: env<IssueRow[]>(null, { error: "permission" }),
    });
    renderTab(ok(overviewData()), ok(vitals));

    const issues = screen.getByRole("region", { name: "Top issues" });
    expect(within(issues).getByText("The Play account can't read this")).toBeInTheDocument();
    expect(
      within(issues).queryByText("No crash or freeze clusters in the last 7 days."),
    ).toBeNull();
    expect(
      within(issues).getByRole("button", { name: "Refresh from Google Play" }),
    ).toBeInTheDocument();
  });
});
