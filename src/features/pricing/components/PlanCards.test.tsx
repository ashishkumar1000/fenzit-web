import { afterEach, describe, expect, it } from "bun:test";
import { cleanup, render, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { classTokens } from "../../../testing/cssSource";
import { PRICING_CARDS, PRICING_SECTIONS } from "../pricingCopy";
import { PlanCards } from "./PlanCards";
import styles from "./PlanCards.module.css";

afterEach(cleanup);

function renderCards() {
  const { container } = render(
    <MemoryRouter>
      <PlanCards />
    </MemoryRouter>,
  );
  const section = container.querySelector("section");
  if (!section) {
    throw new Error("PlanCards did not render a section");
  }
  const grid = within(section).getAllByRole("list")[0];
  if (!grid) {
    throw new Error("PlanCards did not render its card list");
  }
  return {
    section,
    grid,
    cards: Array.from(grid.children) as HTMLElement[],
  };
}

describe("PlanCards", () => {
  it("renders the three truthful terms cards with headings, tags, summaries, prices and features", () => {
    const { section, cards } = renderCards();

    expect(
      within(section).getByRole("heading", { level: 2, name: PRICING_SECTIONS.plans }),
    ).toBeInTheDocument();
    expect(within(section).getByText(PRICING_SECTIONS.plansLead)).toBeInTheDocument();
    expect(cards).toHaveLength(PRICING_CARDS.length);

    cards.forEach((card, index) => {
      const copy = PRICING_CARDS[index];
      if (!copy) {
        throw new Error(`Missing card copy for index ${index}`);
      }
      expect(within(card).getByRole("heading", { level: 3, name: copy.name })).toBeInTheDocument();
      expect(
        within(card)
          .getAllByText(copy.tag)
          .filter((node) => classTokens(node).includes(styles.users)),
      ).toHaveLength(1);
      expect(within(card).getByText(copy.summary)).toBeInTheDocument();
      expect(
        within(card)
          .getAllByText(copy.priceValue)
          .filter((node) => classTokens(node).includes(styles.priceValue)),
      ).toHaveLength(1);
      expect(
        within(card)
          .getAllByText(copy.priceNote)
          .filter((node) => classTokens(node).includes(styles.priceNote)),
      ).toHaveLength(1);

      const features = within(card).getAllByRole("listitem");
      expect(features).toHaveLength(copy.features.length);
      features.forEach((item, featureIndex) => {
        expect(item).toHaveTextContent(copy.features[featureIndex] ?? "");
        const badge = item.querySelector("svg");
        expect(badge).not.toBeNull();
        expect(badge).toHaveAttribute("aria-hidden", "true");
      });
    });
  });

  it("highlights only the middle price card and gives only it the badge", () => {
    const { grid, cards } = renderCards();
    const middle = cards[1] as HTMLElement;
    const badgeText = PRICING_CARDS[1]?.badge;

    expect(badgeText).toBe("Know your price");
    const highlighted = cards.filter((card) => classTokens(card).includes(styles.highlight));
    expect(highlighted).toEqual([middle]);
    expect(within(middle).getByText(badgeText ?? "")).toBeInTheDocument();
    expect(within(grid).getAllByText(badgeText ?? "")).toHaveLength(1);
    expect(within(cards[0] as HTMLElement).queryByText(badgeText ?? "")).toBeNull();
    expect(within(cards[2] as HTMLElement).queryByText(badgeText ?? "")).toBeNull();
  });

  it("sends each card action to its exact approved label and destination", () => {
    const { cards } = renderCards();
    const expected = [
      { label: "Start free", href: "/app/download" },
      { label: "Book a demo", href: "/book-demo" },
      { label: "Contact us", href: "mailto:hello@fenzit.com" },
    ];

    expect(cards).toHaveLength(expected.length);
    cards.forEach((card, index) => {
      const action = expected[index];
      if (!action) {
        throw new Error(`Missing expected action for index ${index}`);
      }
      const link = within(card).getByRole("link", { name: action.label });
      expect(link).toHaveAttribute("href", action.href);
      expect(link).not.toHaveAttribute("target");
    });
  });
});
