import { afterEach, describe, expect, it } from "bun:test";
import { cleanup, render, screen } from "@testing-library/react";
import type { ConfigTab } from "./configLoaders";
import { ConfigSkeleton } from "./ConfigSkeleton";

afterEach(cleanup);

function renderSkeleton(tab: ConfigTab) {
  render(<ConfigSkeleton tab={tab} />);
  const status = screen.getByRole("status", { name: "Loading" });
  const cards = Array.from(status.children);
  const blocks = Array.from(status.querySelectorAll<HTMLElement>('[aria-hidden="true"]'));
  return { status, cards, blocks };
}

describe("ConfigSkeleton — shaped like the loading tab", () => {
  it("announces loading once and keeps every placeholder out of the accessible tree", () => {
    const { status, blocks } = renderSkeleton("mobile");

    expect(status).toHaveAttribute("aria-label", "Loading");
    expect(status.textContent).toBe("");
    expect(blocks.length).toBeGreaterThan(0);
    for (const block of blocks) {
      expect(block.getAttribute("aria-hidden")).toBe("true");
    }
  });

  it("scales the placeholder shape coarsely by tab", () => {
    const play = renderSkeleton("play");
    expect(play.cards.length).toBeGreaterThan(1);
    expect(play.blocks.length).toBeGreaterThan(0);
    cleanup();

    const mobile = renderSkeleton("mobile");
    expect(mobile.cards.length).toBeGreaterThan(1);
    expect(mobile.cards.length).toBeLessThan(play.cards.length);
    cleanup();

    const support = renderSkeleton("support");
    expect(support.cards).toHaveLength(1);
    expect(support.blocks.length).toBeGreaterThan(0);
    cleanup();

    const reviews = renderSkeleton("reviews");
    expect(reviews.cards).toHaveLength(1);
    expect(reviews.blocks.length).toBeGreaterThan(support.blocks.length);
  });
});
