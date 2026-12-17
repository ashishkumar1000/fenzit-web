import { afterEach, describe, expect, it } from "bun:test";
import { cleanup, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { PricingPage } from "./PricingPage";
import { TRIAL_DAYS } from "../config/trial";
import {
  PRICE_PROMISE,
  PRICING_AFTER,
  PRICING_CARDS,
  PRICING_FAQ,
  PRICING_HERO,
  PRICING_PERKS,
  PRICING_SAMPLE,
  PRICING_TRIAL,
  TRIAL_INCLUDES,
  TRIAL_STEPS,
} from "../features/pricing/pricingCopy";
import { FORBIDDEN_COPY } from "../testing/pricingCopyGuards";

afterEach(cleanup);

function renderPricingPage() {
  render(
    <MemoryRouter initialEntries={["/pricing"]}>
      <PricingPage />
    </MemoryRouter>,
  );
  return screen.getByRole("main");
}

describe("PricingPage", () => {
  it("gives the main landmark the skip-link target id and focus target", () => {
    const main = renderPricingPage();

    expect(main).toHaveAttribute("id", "main");
    expect(main).toHaveAttribute("tabindex", "-1");
    expect(document.getElementById("main")).toBe(main);
  });

  it("restores the old pricing sections with approved trial copy and no mock claims", () => {
    const main = renderPricingPage();

    expect(
      within(main).getByRole("heading", { level: 1, name: PRICING_HERO.title }),
    ).toBeInTheDocument();
    expect(within(main).getByText(PRICING_HERO.lead)).toBeInTheDocument();
    expect(within(main).getAllByText(PRICE_PROMISE)).toHaveLength(2);
    const mainText = main.textContent ?? "";
    expect(mainText.split(PRICE_PROMISE).length - 1).toBe(4);

    expect(
      within(main).getByRole("heading", { level: 2, name: PRICING_TRIAL.title }),
    ).toBeInTheDocument();
    expect(
      within(main).getByRole("heading", { level: 2, name: "How pricing works after the trial" }),
    ).toBeInTheDocument();
    expect(
      within(main).getByRole("heading", { level: 2, name: "See what every team gets" }),
    ).toBeInTheDocument();
    expect(
      within(main).getByRole("heading", { level: 2, name: "What every team gets" }),
    ).toBeInTheDocument();
    expect(
      within(main).getByRole("heading", { level: 2, name: PRICING_AFTER.title }),
    ).toBeInTheDocument();
    expect(
      within(main).getByRole("heading", { level: 2, name: "Frequently asked questions" }),
    ).toBeInTheDocument();

    for (const item of [...TRIAL_INCLUDES, ...PRICING_PERKS.map((perk) => perk.title)]) {
      expect(within(main).getAllByText(item).length).toBeGreaterThan(0);
    }
    expect(within(main).getAllByRole("heading", { level: 3 })).toHaveLength(
      TRIAL_STEPS.length + PRICING_CARDS.length,
    );
    expect(main.textContent).toContain(`${TRIAL_DAYS} days`);

    for (const term of FORBIDDEN_COPY) {
      expect(mainText).not.toMatch(term);
    }
  });

  it("keeps a clean H1 to H2 to H3 heading outline", () => {
    const main = renderPricingPage();
    const levels = [...main.querySelectorAll("h1,h2,h3,h4,h5,h6")].map((heading) =>
      Number(heading.tagName.slice(1)),
    );
    expect(levels[0]).toBe(1);
    let previous = levels[0] ?? 1;
    for (const level of levels) {
      expect(level).toBeLessThanOrEqual(previous + 1);
      previous = level;
    }
  });

  it("keeps explicit list semantics on every pricing list, including ordered steps", () => {
    const main = renderPricingPage();

    const lists = within(main).getAllByRole("list");
    expect(lists).toHaveLength(8);
    expect(lists.map((list) => list.tagName)).toEqual([
      "UL",
      "UL",
      "UL",
      "OL",
      "UL",
      "UL",
      "UL",
      "UL",
    ]);
    for (const list of lists) {
      expect(list).toHaveAttribute("role", "list");
    }
    for (const list of lists) {
      expect(Array.from(list.children).map((child) => child.tagName)).toEqual(
        Array.from(list.children).map(() => "LI"),
      );
    }
    expect(lists.map((list) => list.children.length)).toEqual([
      PRICING_PERKS.length,
      TRIAL_INCLUDES.length,
      PRICING_SAMPLE.rows.length,
      TRIAL_STEPS.length,
      PRICING_CARDS.length,
      PRICING_CARDS[0]?.features.length,
      PRICING_CARDS[1]?.features.length,
      PRICING_CARDS[2]?.features.length,
    ]);
  });

  it("labels the honest sample panel and keeps its copy approved-only", () => {
    const main = renderPricingPage();

    const sample = within(main).getByRole("group", { name: PRICING_SAMPLE.caption });
    expect(within(sample).getByText(PRICING_SAMPLE.label)).toBeInTheDocument();
    expect(within(sample).getAllByRole("listitem")).toHaveLength(PRICING_SAMPLE.rows.length);
    expect(within(sample).getAllByText("Included")).toHaveLength(PRICING_SAMPLE.rows.length);
    expect(within(sample).getByText("Attendance")).toBeInTheDocument();
    expect(within(sample).getByText("Office-distance check-in")).toBeInTheDocument();
    expect(within(sample).getByText("Jobs")).toBeInTheDocument();
    expect(within(sample).getByText("Jobs with photos and signatures")).toBeInTheDocument();
    expect(within(sample).queryByRole("complementary")).toBeNull();
    expect(within(sample).queryByText("Active")).toBeNull();
    expect(within(sample).queryByText("Live")).toBeNull();
    expect(within(sample).queryByRole("heading")).toBeNull();
    expect(within(sample).queryByRole("link")).toBeNull();
    expect(within(sample).queryByRole("button")).toBeNull();
  });

  it("points the trial, card and contact actions at the approved destinations", () => {
    const main = renderPricingPage();

    const featureLinks = within(main).getAllByRole("link", { name: "See the features" });
    expect(featureLinks).toHaveLength(1);
    expect(featureLinks[0]?.getAttribute("href")).toBe("/features");

    const startLinks = within(main).getAllByRole("link", { name: "Start free" });
    expect(startLinks).toHaveLength(1);
    for (const link of startLinks) {
      expect(link.getAttribute("href")).toBe("/app/download");
    }

    const demoLinks = within(main).getAllByRole("link", { name: "Book a demo" });
    expect(demoLinks).toHaveLength(3);
    for (const link of demoLinks) {
      expect(link.getAttribute("href")).toBe("/book-demo");
    }

    const phoneLinks = within(main).getAllByRole("link", { name: "+91 92792 30451" });
    expect(phoneLinks).toHaveLength(1);
    expect(phoneLinks[0]?.getAttribute("href")).toBe("tel:+919279230451");

    const emailLinks = within(main).getAllByRole("link", { name: "hello@fenzit.com" });
    expect(emailLinks).toHaveLength(1);
    for (const email of emailLinks) {
      expect(email.getAttribute("href")).toBe("mailto:hello@fenzit.com");
    }
    expect(within(main).getByRole("link", { name: "Contact us" }).getAttribute("href")).toBe(
      "mailto:hello@fenzit.com",
    );
  });

  it("renders the four approved FAQ entries with the first answer open", () => {
    const main = renderPricingPage();
    const details = main.querySelectorAll("details");
    expect(details).toHaveLength(PRICING_FAQ.length);
    expect(details[0]?.hasAttribute("open")).toBe(true);
    for (const item of Array.from(details).slice(1)) {
      expect(item.hasAttribute("open")).toBe(false);
    }
  });
});
