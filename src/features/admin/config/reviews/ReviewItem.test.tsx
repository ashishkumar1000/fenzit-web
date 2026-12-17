import { afterEach, describe, expect, it } from "bun:test";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import type { Review } from "../playApi";
import { ReviewItem } from "./ReviewItem";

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
    thumbsUp: 2,
    updatedAt: new Date().toISOString(),
    replyText: null,
    replyUpdatedAt: null,
    ...overrides,
  };
}

function renderItem(item: Review = review()): HTMLElement {
  const router = createMemoryRouter(
    [
      {
        path: "/admin/config",
        element: (
          <ul aria-label="Reviews">
            <ReviewItem review={item} index={0} />
          </ul>
        ),
        action: async () => null,
      },
    ],
    { initialEntries: ["/admin/config?tab=reviews"] },
  );
  render(<RouterProvider router={router} />);
  return screen.getByRole("listitem");
}

describe("ReviewItem — one review's facts", () => {
  it("shows the reviewer, rating, age, metadata, text, helpful count and reply prompt", () => {
    renderItem();

    expect(screen.getByText("Asha Rao")).toBeTruthy();
    const avatar = screen.getByText("A");
    expect(avatar.getAttribute("aria-hidden")).toBe("true");
    expect(screen.getByRole("img", { name: "4 out of 5 stars" })).toBeTruthy();
    expect(screen.getByText("just now")).toBeTruthy();
    expect(screen.getByText("Needs a reply")).toBeTruthy();
    expect(screen.getByText("v1.4.1 · Pixel 8 · Android API 34 · en")).toBeTruthy();
    expect(screen.getByText("Love it")).toBeTruthy();
    expect(screen.getByText("2 people found this helpful")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Reply" })).toBeTruthy();
  });

  it("uses the anonymous fallback and omits empty metadata and helpful lines", () => {
    renderItem(
      review({
        author: null,
        text: "",
        language: null,
        versionName: null,
        device: null,
        androidVersion: null,
        thumbsUp: 0,
      }),
    );

    const item = screen.getByRole("listitem");
    expect(screen.getByText("A Google user")).toBeTruthy();
    expect(screen.getByText("?")).toBeTruthy();
    expect(screen.getByText("No text, rating only.")).toBeTruthy();
    expect(item.textContent).not.toContain("·");
    expect(item.textContent).not.toContain("found this helpful");
  });

  it("uses the singular helpful wording for one person", () => {
    renderItem(review({ thumbsUp: 1 }));
    expect(screen.getByText("1 person found this helpful")).toBeTruthy();
  });
});

describe("ReviewItem — reply display and editing", () => {
  it("shows the saved reply and lets the admin open and cancel an edit", () => {
    renderItem(
      review({ replyText: "Thanks for the kind words", replyUpdatedAt: new Date().toISOString() }),
    );

    expect(screen.getByText("Our reply · just now")).toBeTruthy();
    expect(screen.getByText("Thanks for the kind words")).toBeTruthy();
    expect(screen.queryByText("Needs a reply")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Edit reply" }));

    expect(screen.getByLabelText("Edit your reply — it is public on Google Play")).toHaveValue(
      "Thanks for the kind words",
    );
    expect(screen.queryByRole("button", { name: "Edit reply" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    expect(screen.getByText("Thanks for the kind words")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Edit reply" })).toBeTruthy();
  });

  it("shows 'Our reply' without a time when the reply has no update timestamp", () => {
    renderItem(review({ replyText: "Thanks" }));
    expect(screen.getByText("Our reply")).toBeTruthy();
  });
});
