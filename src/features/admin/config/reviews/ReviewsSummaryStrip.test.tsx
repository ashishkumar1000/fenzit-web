import { afterEach, describe, expect, it } from "bun:test";
import { cleanup, render, screen, within } from "@testing-library/react";
import type { ReviewsSummary } from "../playApi";
import { ReviewsSummaryStrip } from "./ReviewsSummaryStrip";

afterEach(cleanup);

function numberFor(label: string): string {
  const term = screen.getByText(label);
  return term.parentElement?.querySelector("dd")?.textContent ?? "";
}

function rowTexts(): string[] {
  const list = screen.getByRole("list", { name: "Reviews by star rating" });
  return within(list)
    .getAllByRole("listitem")
    .map((row) => row.textContent ?? "");
}

describe("ReviewsSummaryStrip — last 90 days at a glance", () => {
  it("shows an em dash and zero stars when there are no reviews yet", () => {
    const summary: ReviewsSummary = { count: 0, avgStars: null, unreplied: 0, byStar: [] };
    render(<ReviewsSummaryStrip summary={summary} />);

    expect(screen.getByText("—")).toBeTruthy();
    expect(screen.getByRole("img", { name: "0 out of 5 stars" })).toBeTruthy();
    expect(screen.getByText("Average of synced reviews, last 90 days")).toBeTruthy();
    expect(numberFor("Reviews")).toBe("0");
    expect(numberFor("Waiting for a reply")).toBe("0");
    expect(rowTexts()).toEqual([
      "5★0 reviews with 5 stars",
      "4★0 reviews with 4 stars",
      "3★0 reviews with 3 stars",
      "2★0 reviews with 2 stars",
      "1★0 reviews with 1 star",
    ]);
  });

  it("formats the average to one decimal and rounds the stars to the nearest whole star", () => {
    const summary: ReviewsSummary = {
      count: 1200,
      avgStars: 4.26,
      unreplied: 3,
      byStar: [1, 2, 3, 4, 5],
    };
    render(<ReviewsSummaryStrip summary={summary} />);

    expect(screen.getByText("4.3")).toBeTruthy();
    expect(screen.getByRole("img", { name: "4 out of 5 stars" })).toBeTruthy();
    expect(numberFor("Reviews")).toBe("1,200");
    expect(numberFor("Waiting for a reply")).toBe("3");
  });

  it("maps byStar from one star to five stars and fills missing buckets with zero", () => {
    const summary: ReviewsSummary = { count: 7, avgStars: 5, unreplied: 0, byStar: [7] };
    render(<ReviewsSummaryStrip summary={summary} />);

    expect(screen.getByRole("img", { name: "5 out of 5 stars" })).toBeTruthy();
    expect(rowTexts()).toEqual([
      "5★0 reviews with 5 stars",
      "4★0 reviews with 4 stars",
      "3★0 reviews with 3 stars",
      "2★0 reviews with 2 stars",
      "1★7 reviews with 1 star",
    ]);
  });

  it("uses singular review and star wording for one-item buckets", () => {
    const summary: ReviewsSummary = {
      count: 2,
      avgStars: 3,
      unreplied: 0,
      byStar: [1, 0, 0, 0, 1],
    };
    render(<ReviewsSummaryStrip summary={summary} />);

    expect(rowTexts()).toEqual([
      "5★1 review with 5 stars",
      "4★0 reviews with 4 stars",
      "3★0 reviews with 3 stars",
      "2★0 reviews with 2 stars",
      "1★1 review with 1 star",
    ]);
  });

  it("uses the Indian grouping for large counts", () => {
    const summary: ReviewsSummary = {
      count: 123456,
      avgStars: 0,
      unreplied: 1234,
      byStar: [0, 0, 0, 0, 0],
    };
    render(<ReviewsSummaryStrip summary={summary} />);

    expect(screen.getByText("0.0")).toBeTruthy();
    expect(numberFor("Reviews")).toBe("1,23,456");
    expect(numberFor("Waiting for a reply")).toBe("1,234");
  });
});
