import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "bun:test";
import {
  FEATURE_COPY,
  PRICE_PROMISE,
  PRICING_ACTIONS,
  PRICING_AFTER,
  PRICING_CALCULATOR,
  PRICING_CARDS,
  PRICING_CONTACTS,
  PRICING_FAQ,
  PRICING_HERO,
  PRICING_LINKS,
  PRICING_PERKS,
  PRICING_SAMPLE,
  PRICING_SECTIONS,
  PRICING_TRIAL,
  TRIAL_INCLUDES,
  TRIAL_STEPS,
} from "./pricingCopy";
import { TRIAL_DAYS } from "../../config/trial";
import { PRICING_PAGE } from "../../app/pageMeta";
import {
  FORBIDDEN_COPY,
  PRICING_SOURCE_FILES,
  stripTemplateExpressions,
} from "../../testing/pricingCopyGuards";

function visiblePricingCopy(): string[] {
  return [
    PRICING_HERO.title,
    PRICING_HERO.lead,
    PRICING_HERO.priceNote,
    ...PRICING_PERKS.flatMap((perk) => [perk.title, perk.detail]),
    PRICING_TRIAL.badge,
    PRICING_TRIAL.badgeNote,
    PRICING_TRIAL.title,
    PRICING_TRIAL.text,
    ...TRIAL_INCLUDES,
    PRICING_SAMPLE.caption,
    PRICING_SAMPLE.label,
    PRICING_SAMPLE.note,
    ...PRICING_SAMPLE.rows.flatMap((row) => [row.title, row.detail, row.status]),
    ...Object.values(PRICING_SECTIONS),
    ...Object.values(PRICING_ACTIONS),
    PRICING_CONTACTS.phone,
    PRICING_CONTACTS.email,
    ...TRIAL_STEPS.flatMap((step) => [step.badge, step.title, step.body, step.footer]),
    PRICING_CALCULATOR.eyebrow,
    PRICING_CALCULATOR.title,
    PRICING_CALCULATOR.text,
    PRICING_CALCULATOR.sliderLabel,
    PRICING_CALCULATOR.memberUnit,
    ...PRICING_CALCULATOR.ticks,
    ...PRICING_CALCULATOR.stats.flatMap((stat) => [stat.label, stat.value, stat.note]),
    ...PRICING_CARDS.flatMap((card) => [
      card.name,
      card.tag,
      card.summary,
      card.priceValue,
      card.priceNote,
      ...card.features,
      card.cta,
      ...(card.badge ? [card.badge] : []),
    ]),
    PRICING_AFTER.badge,
    PRICING_AFTER.title,
    PRICING_AFTER.text,
    PRICING_AFTER.prompt,
    PRICING_AFTER.demo,
    PRICING_AFTER.footTitle,
    PRICING_AFTER.footNote,
    ...PRICING_FAQ.flatMap((entry) => [entry.question, entry.answer]),
  ];
}

describe("pricing copy", () => {
  it("pins the single 180-day trial constant and builds the copy from it", () => {
    expect(TRIAL_DAYS).toBe(180);
    expect(PRICING_HERO.title).toBe("Pricing");
    expect(PRICING_HERO.lead).toContain(`${TRIAL_DAYS} days`);
    expect(PRICING_TRIAL.title).toContain(`${TRIAL_DAYS} days`);
    expect(PRICING_FAQ.find((entry) => entry.key === "trial")?.answer).toContain(
      `${TRIAL_DAYS} days`,
    );
  });

  it("carries no mock price, plan, calculator or unapproved promise", () => {
    for (const text of visiblePricingCopy()) {
      for (const term of FORBIDDEN_COPY) {
        expect(text).not.toMatch(term);
      }
    }
  });

  it("keeps forbidden copy out of the pricing metadata and llms.txt line", () => {
    const llms = readFileSync(join(import.meta.dir, "../../../public/llms.txt"), "utf8");
    const pricingLine = llms.split("\n").find((line) => line.startsWith("- [Pricing]("));
    expect(pricingLine).toBeDefined();
    for (const text of [PRICING_PAGE.title, PRICING_PAGE.description, pricingLine ?? ""]) {
      for (const term of FORBIDDEN_COPY) {
        expect(text).not.toMatch(term);
      }
    }
  });

  it("keeps forbidden copy out of every pricing component and page source file", () => {
    for (const file of PRICING_SOURCE_FILES) {
      const source = stripTemplateExpressions(readFileSync(file.path, "utf8"));
      for (const term of FORBIDDEN_COPY) {
        expect(source).not.toMatch(term);
      }
    }
  });

  it("allows template expressions in source but still rejects literal dollar claims", () => {
    const source = [
      "const allowed = `Start free for ${TRIAL_DAYS} days`;",
      'const nested = `${SALES_PHONE_HREF.replace("tel:+", "")}`;',
      'const quoted = "${price}";',
    ].join("\n");
    const stripped = stripTemplateExpressions(source);
    expect(stripped).toContain("Start free for");
    expect(stripped).not.toContain("TRIAL_DAYS");
    expect(stripped).toContain('quoted = "${price}"');
    expect(stripped).toContain("$");
    expect(FORBIDDEN_COPY.some((term) => term.test(stripped))).toBe(true);
    expect(FORBIDDEN_COPY.some((term) => term.test("$0"))).toBe(true);
    expect(FORBIDDEN_COPY.some((term) => term.test("₹99"))).toBe(true);
  });

  it("still catches forbidden words hidden inside template expressions", () => {
    const source = [
      'const choice = `${flag ? "Cancel" : "Keep"}`;',
      "const nested = `${`Pay ${ok ? 'per month' : 'later'}`}`;",
      "const allowed = `${TRIAL_DAYS} days`;",
    ].join("\n");
    const stripped = stripTemplateExpressions(source);
    expect(stripped).toMatch(/Cancel/);
    expect(stripped).toMatch(/per month/);
    expect(stripped).not.toContain("TRIAL_DAYS");
    expect(stripped).not.toContain("flag");
    expect(FORBIDDEN_COPY.some((term) => term.test(stripped))).toBe(true);
    expect(
      FORBIDDEN_COPY.some((term) => term.test(stripTemplateExpressions("`${TRIAL_DAYS} days`"))),
    ).toBe(false);
  });

  it("sends the restored actions to the approved destinations", () => {
    expect(PRICING_LINKS.features).toBe("/features");
    expect(PRICING_LINKS.startFree).toBe("/app/download");
    expect(PRICING_LINKS.bookDemo).toBe("/book-demo");
    expect(PRICING_LINKS.phone).toBe("tel:+919279230451");
    expect(PRICING_LINKS.email).toBe("mailto:hello@fenzit.com");
    expect(PRICING_ACTIONS.seeFeatures).toBe("See the features");
  });

  it("keeps the approved contact labels on one source", () => {
    expect(PRICING_CONTACTS.phone).toBe("+91 92792 30451");
    expect(PRICING_CONTACTS.email).toBe("hello@fenzit.com");
  });

  it("labels the honest sample panel with exact approved rows and included statuses", () => {
    expect(PRICING_SAMPLE.caption).toBe("Sample view");
    expect(PRICING_SAMPLE.label).toBe(`Sample view · ${TRIAL_DAYS} days`);
    expect(PRICING_SAMPLE.rows).toEqual([
      {
        key: "attendance",
        title: "Attendance",
        detail: "Office-distance check-in",
        status: "Included",
      },
      {
        key: "jobs",
        title: "Jobs",
        detail: "Jobs with photos and signatures",
        status: "Included",
      },
    ]);
  });

  it("keeps the approved feature labels on one shared map across every section", () => {
    expect(FEATURE_COPY).toEqual({
      attendance: "Attendance with office-distance check-in",
      leave: "Leave requests and approvals",
      jobs: "Jobs with photos and signatures",
      salary: "Salary, PF and ESI",
      downloads: "PDF, Excel and CSV downloads",
      support: "Phone and email support",
    });
    expect(TRIAL_INCLUDES).toEqual([
      FEATURE_COPY.attendance,
      FEATURE_COPY.leave,
      FEATURE_COPY.jobs,
      FEATURE_COPY.salary,
      FEATURE_COPY.downloads,
      FEATURE_COPY.support,
    ]);
    expect(PRICING_SAMPLE.rows[1]?.detail).toBe(FEATURE_COPY.jobs);
    expect(PRICING_PERKS.find((perk) => perk.key === "support")?.title).toBe(FEATURE_COPY.support);
    expect(PRICING_CARDS[0]?.features).toEqual([
      FEATURE_COPY.attendance,
      FEATURE_COPY.leave,
      FEATURE_COPY.jobs,
      FEATURE_COPY.salary,
    ]);
    expect(PRICING_CARDS[2]?.priceNote).toBe(FEATURE_COPY.downloads);
    expect(PRICING_CARDS[2]?.features[0]).toBe(FEATURE_COPY.downloads);
    expect(PRICING_CARDS[2]?.features[1]).toBe(FEATURE_COPY.support);
  });

  it("keeps the price promise in one constant across the page", () => {
    expect(PRICING_HERO.priceNote).toBe(PRICE_PROMISE);
    expect(PRICING_FAQ.find((entry) => entry.key === "price")?.answer).toStartWith(PRICE_PROMISE);
    expect(PRICING_CALCULATOR.stats.find((stat) => stat.key === "price")?.note).toBe(PRICE_PROMISE);
    expect(PRICING_AFTER.text).toStartWith(PRICE_PROMISE);
  });

  it("has the restored section counts, unique keys and non-empty copy", () => {
    expect(PRICING_PERKS).toHaveLength(4);
    expect(TRIAL_INCLUDES).toHaveLength(6);
    expect(TRIAL_STEPS).toHaveLength(3);
    expect(PRICING_CALCULATOR.stats).toHaveLength(4);
    expect(PRICING_CARDS).toHaveLength(3);
    expect(PRICING_FAQ).toHaveLength(4);

    const faqKeys = PRICING_FAQ.map((entry) => entry.key);
    expect(new Set(faqKeys).size).toBe(faqKeys.length);
    for (const entry of PRICING_FAQ) {
      expect(entry.question.trim().length).toBeGreaterThan(0);
      expect(entry.answer.trim().length).toBeGreaterThan(0);
    }
    for (const card of PRICING_CARDS) {
      expect(Boolean(card.to) !== Boolean(card.href)).toBe(true);
      expect(card.features.length).toBeGreaterThan(0);
    }
  });

  it("does not repeat a step title verbatim in its body", () => {
    for (const step of TRIAL_STEPS) {
      expect(step.body.toLowerCase()).not.toContain(step.title.toLowerCase());
    }
  });
});
