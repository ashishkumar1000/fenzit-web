import type { ReactNode } from "react";
import { afterEach, describe, expect, it } from "bun:test";
import { cleanup, render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import type { Envelope, SyncKind } from "../playApi";
import { PlayCard } from "./PlayCard";

afterEach(cleanup);

type CardEnvelope = Pick<Envelope<unknown>, "data" | "fetchedAt" | "stale" | "error">;

const recentIso = () => new Date(Date.now() - 20_000).toISOString();

function renderCard(
  envelope: CardEnvelope | null,
  options: {
    title?: string;
    subtitle?: string;
    kinds?: SyncKind[];
    glyph?: ReactNode;
    children?: ReactNode;
  } = {},
) {
  const router = createMemoryRouter(
    [
      {
        path: "/admin/config",
        element: (
          <PlayCard
            title={options.title ?? "App health"}
            subtitle={options.subtitle}
            glyph={options.glyph ?? <span data-testid="glyph" />}
            envelope={envelope}
            kinds={options.kinds ?? ["vitals", "issues"]}
          >
            {options.children ?? <p>Card body</p>}
          </PlayCard>
        ),
      },
    ],
    { initialEntries: ["/admin/config?tab=play"] },
  );
  return render(<RouterProvider router={router} />);
}

const ready = (overrides: Partial<CardEnvelope> = {}): CardEnvelope => ({
  data: { value: 1 },
  fetchedAt: recentIso(),
  stale: false,
  error: null,
  ...overrides,
});

describe("PlayCard — heading, subtitle and stamp", () => {
  it("names the section by its heading and links the title and subtitle", () => {
    renderCard(ready(), { subtitle: "Android vitals from Google Play" });

    const region = screen.getByRole("region", { name: "App health" });
    const heading = screen.getByRole("heading", { name: "App health" });
    expect(heading.id).not.toBe("");
    expect(region.getAttribute("aria-labelledby")).toBe(heading.id);
    expect(screen.getByText("Android vitals from Google Play")).toBeInTheDocument();
    expect(screen.getByText("Card body")).toBeInTheDocument();
  });

  it("links the region to its heading for a wide card with several sync kinds", () => {
    renderCard(ready(), { title: "Store listing", kinds: ["tracks", "listing"] });

    const region = screen.getByRole("region", { name: "Store listing" });
    const heading = screen.getByRole("heading", { name: "Store listing" });
    expect(heading.id).not.toBe("");
    expect(region.getAttribute("aria-labelledby")).toBe(heading.id);
  });

  it("shows the stamp with Refresh only when the envelope is present and configured", () => {
    renderCard(ready());

    expect(screen.getByRole("button", { name: "Refresh from Google Play" })).toBeInTheDocument();
    expect(screen.getByText("Synced just now")).toBeInTheDocument();
  });

  it("omits the stamp when the card failed to load or Play access is not configured", () => {
    renderCard(null);
    expect(screen.queryByRole("button", { name: "Refresh from Google Play" })).toBeNull();

    cleanup();
    renderCard(ready({ data: null, error: "not_configured" }));
    expect(screen.queryByRole("button", { name: "Refresh from Google Play" })).toBeNull();
  });
});

describe("PlayCard — empty and error states replace the body", () => {
  it("explains a card whose endpoint failed to load and hides its children", () => {
    renderCard(null);

    expect(screen.getByText("Could not load this card")).toBeInTheDocument();
    expect(
      screen.getByText("Check your connection, then use Refresh or reload the page."),
    ).toBeInTheDocument();
    expect(screen.queryByText("Card body")).toBeNull();
  });

  it("explains missing Play access and draws the locked glyph as decoration", () => {
    const { container } = renderCard(ready({ data: null, error: "not_configured" }));

    expect(screen.getByText("Google Play access is not set up")).toBeInTheDocument();
    expect(
      screen.getByText(
        "The server has no Play service account yet. Once it is added, this fills in after the next sync.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText("Card body")).toBeNull();
    // The stamp is hidden too, so only the decorative locked glyph (96px) is present.
    const svgs = [...container.querySelectorAll("svg")];
    expect(svgs).toHaveLength(1);
    expect(svgs[0].getAttribute("aria-hidden")).toBe("true");
    expect(svgs[0].getAttribute("width")).toBe("96");
  });

  it("explains a permission problem on the Play account and hides the body", () => {
    const { container } = renderCard(ready({ data: null, error: "permission" }));

    expect(screen.getByText("The Play account can't read this")).toBeInTheDocument();
    expect(
      screen.getByText(
        "Give the service account the right permission in Play Console, then refresh.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText("Card body")).toBeNull();
    expect(container.querySelector('svg[width="96"]')?.getAttribute("aria-hidden")).toBe("true");
  });

  it("explains an unanswered Play request without the locked glyph", () => {
    const { container } = renderCard(ready({ data: null, error: "unavailable" }));

    expect(screen.getByText("Google Play did not answer")).toBeInTheDocument();
    expect(
      screen.getByText("The last sync could not reach Google Play. Try Refresh in a minute."),
    ).toBeInTheDocument();
    expect(screen.queryByText("Card body")).toBeNull();
    // Only the refresh stamp's glyph is present; there is no locked empty art.
    expect(container.querySelectorAll("svg")).toHaveLength(1);
    expect(container.querySelector('svg[width="96"]')).toBeNull();
  });

  it("explains a never-synced card when there is no data and no error", () => {
    renderCard(ready({ data: null, error: null, fetchedAt: null }));

    // The stamp says not synced yet and the empty state explains how to fetch it.
    expect(screen.getAllByText("Not synced yet")).toHaveLength(2);
    expect(
      screen.getByText("This syncs every night. Use Refresh to fetch it now."),
    ).toBeInTheDocument();
    expect(screen.queryByText("Card body")).toBeNull();
  });

  it("keeps the not-configured state ahead of stale data and hides the body", () => {
    renderCard(ready({ error: "not_configured" }));

    expect(screen.getByText("Google Play access is not set up")).toBeInTheDocument();
    expect(screen.queryByText("Card body")).toBeNull();
  });
});

describe("PlayCard — stale data with a failed last sync", () => {
  it("warns that the body is older data and still renders the children", () => {
    renderCard(ready({ error: "unavailable", stale: true }));

    expect(screen.getByText("The last sync failed, so this shows older data.")).toBeInTheDocument();
    expect(screen.getAllByRole("status")).toHaveLength(2);
    expect(screen.getByText("Card body")).toBeInTheDocument();
    expect(screen.getByText("Synced just now · may be out of date")).toBeInTheDocument();
  });

  it("shows no warning when the envelope carries data with no error", () => {
    renderCard(ready({ error: null }));

    expect(screen.queryByText("The last sync failed, so this shows older data.")).toBeNull();
    expect(screen.getByText("Card body")).toBeInTheDocument();
  });
});
