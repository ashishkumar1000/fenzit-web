import { afterEach, describe, expect, it } from "bun:test";
import { cleanup, render, screen, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import type { Review, ReviewsPage } from "../playApi";
import type { ReviewFilters } from "../reviewsQuery";
import { ReviewsTab } from "./ReviewsTab";

afterEach(cleanup);

function review(overrides: Partial<Review> = {}): Review {
  return {
    reviewId: "r-1",
    author: "Asha Rao",
    stars: 4,
    text: "Love it",
    language: "en",
    versionName: "1.4.1",
    versionCode: 100,
    device: "Pixel 8",
    androidVersion: 34,
    thumbsUp: 0,
    updatedAt: new Date().toISOString(),
    replyText: null,
    replyUpdatedAt: null,
    ...overrides,
  };
}

function filters(overrides: Partial<ReviewFilters> = {}): ReviewFilters {
  return { stars: [], unreplied: false, versionCode: "", q: "", limit: 25, ...overrides };
}

function page(overrides: Partial<ReviewsPage> = {}): ReviewsPage {
  return {
    items: [review()],
    nextCursor: null,
    summary: { count: 1, avgStars: 4, unreplied: 1, byStar: [0, 0, 0, 0, 1] },
    sync: { data: null, fetchedAt: new Date().toISOString(), stale: false, error: null },
    ...overrides,
  };
}

function renderTab(data: ReviewsPage = page(), applied: ReviewFilters = filters()) {
  const router = createMemoryRouter(
    [{ path: "/admin/config", element: <ReviewsTab reviews={data} filters={applied} /> }],
    { initialEntries: ["/admin/config?tab=reviews"] },
  );
  render(<RouterProvider router={router} />);
  return router;
}

describe("ReviewsTab — synced reviews, filters and pagination", () => {
  it("shows the card, summary, filter bar and one review without Show more at the end", () => {
    renderTab();

    expect(screen.getByRole("heading", { name: "Play Store reviews" })).toBeTruthy();
    expect(screen.getByText("Reviews")).toBeTruthy();
    const list = screen.getByRole("list", { name: "Reviews" });
    expect(within(list).getAllByRole("listitem")).toHaveLength(1);
    expect(within(list).getByText("Love it")).toBeTruthy();
    expect(screen.getByLabelText("Search review text")).toBeTruthy();
    expect(screen.getByText("Showing 1")).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Show more" })).toBeNull();
    expect(
      screen.queryByText("Showing the newest 100. Use filters to find older ones."),
    ).toBeNull();
  });

  it("offers Show more with the next limit and keeps every active filter in its link", () => {
    renderTab(
      page({ items: [review(), review({ reviewId: "r-2" })], nextCursor: "cursor-2" }),
      filters({ stars: [4, 5], unreplied: true, versionCode: "42", q: "great app", limit: 25 }),
    );

    expect(screen.getByText("Showing 2+")).toBeTruthy();
    const link = screen.getByRole("link", { name: "Show more" });
    const params = new URL(link.getAttribute("href") ?? "", "http://x").searchParams;
    expect(params.get("tab")).toBe("reviews");
    expect(params.getAll("stars")).toEqual(["4", "5"]);
    expect(params.get("unreplied")).toBe("1");
    expect(params.get("version")).toBe("42");
    expect(params.get("q")).toBe("great app");
    expect(params.get("limit")).toBe("50");
  });

  it("stops offering Show more at the 100 cap and explains how to find older reviews", () => {
    renderTab(page({ nextCursor: "cursor-9" }), filters({ limit: 100 }));

    expect(screen.queryByRole("link", { name: "Show more" })).toBeNull();
    expect(screen.getByText("Showing 1+")).toBeTruthy();
    expect(
      screen.getByText("Showing the newest 100. Use filters to find older ones."),
    ).toBeTruthy();
  });

  it("shows the never-synced empty state with a hidden glyph and no Clear link", () => {
    renderTab(page({ items: [], nextCursor: null }));

    const title = screen.getByText("No reviews synced yet");
    expect(title).toBeTruthy();
    expect(
      screen.getByText(
        "When people leave reviews on Google Play, they appear here after the next sync.",
      ),
    ).toBeTruthy();
    const glyph = title.parentElement?.querySelector("svg");
    expect(glyph?.getAttribute("aria-hidden")).toBe("true");
    expect(glyph?.textContent).toBe("");
    expect(screen.queryByRole("link", { name: "Clear filters" })).toBeNull();
    expect(screen.queryByRole("list", { name: "Reviews" })).toBeNull();
  });

  const activeFilters: Array<[string, Partial<ReviewFilters>]> = [
    ["stars", { stars: [2] }],
    ["unreplied", { unreplied: true }],
    ["versionCode", { versionCode: "7" }],
    ["q", { q: "slow" }],
  ];
  it.each(activeFilters)("explains the filtered empty state when only %s is active", (_name, f) => {
    renderTab(page({ items: [], nextCursor: null }), filters(f));

    expect(screen.getByText("No reviews match these filters")).toBeTruthy();
    expect(screen.getByText("Try fewer filters, or clear them to see every review.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Clear filters" })).toHaveAttribute(
      "href",
      "/admin/config?tab=reviews",
    );
  });

  it("shows the not-configured card instead of the review body when Play access is missing", () => {
    renderTab(
      page({
        items: [],
        nextCursor: null,
        sync: { data: null, fetchedAt: null, stale: false, error: "not_configured" },
      }),
    );

    expect(screen.getByText("Google Play access is not set up")).toBeTruthy();
    expect(
      screen.getByText(
        "The server has no Play service account yet. Once it is added, this fills in after the next sync.",
      ),
    ).toBeTruthy();
    expect(screen.queryByLabelText("Search review text")).toBeNull();
    expect(screen.queryByRole("list", { name: "Reviews" })).toBeNull();
  });

  it("keeps showing the reviews with a stale-sync warning when the last sync failed", () => {
    renderTab(
      page({
        sync: {
          data: null,
          fetchedAt: new Date().toISOString(),
          stale: true,
          error: "unavailable",
        },
      }),
    );

    expect(screen.getByText("The last sync failed, so this shows older data.")).toBeTruthy();
    expect(within(screen.getByRole("list", { name: "Reviews" })).getByText("Love it")).toBeTruthy();
  });
});
