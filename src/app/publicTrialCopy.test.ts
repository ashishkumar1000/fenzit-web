import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "bun:test";
import { TRIAL_DAYS } from "../config/trial";
import { PRICING_SOURCE_FILES } from "../testing/pricingCopyGuards";
import { PRICING_PAGE } from "./pageMeta";

// The public trial copy moved from 90 days to 180 days. Search and AI answers
// quote these pages, so the old claim must not survive in any of them, the
// pricing page must read the one constant, and the static files that cannot
// import it must still carry the same number.
const SOURCES = [
  {
    name: "the landing hero",
    path: join(import.meta.dir, "../features/landing/components/Hero.tsx"),
  },
  {
    name: "the landing FAQ",
    path: join(import.meta.dir, "../features/landing/components/Faq.tsx"),
  },
  { name: "the page metadata", path: join(import.meta.dir, "pageMeta.ts") },
  { name: "public/llms.txt", path: join(import.meta.dir, "../../public/llms.txt") },
  {
    name: "the app-download page",
    path: join(import.meta.dir, "../features/landing/components/GetApp.tsx"),
  },
  { name: "the trial constant", path: join(import.meta.dir, "../config/trial.ts") },
  ...PRICING_SOURCE_FILES,
  {
    name: "the use-case page",
    path: join(import.meta.dir, "../features/use-case/components/UseCasePage.tsx"),
  },
  {
    name: "the service-business use case",
    path: join(import.meta.dir, "../features/use-case/content/serviceBusiness.ts"),
  },
  { name: "the attendance page", path: join(import.meta.dir, "../pages/AttendancePage.tsx") },
  {
    name: "the attendance problem and leave copy",
    path: join(import.meta.dir, "../features/attendance/components/AttendancePitch.tsx"),
  },
  {
    name: "the attendance steps copy",
    path: join(import.meta.dir, "../features/attendance/components/AttendanceSteps.tsx"),
  },
  { name: "the features page", path: join(import.meta.dir, "../pages/FeaturesPage.tsx") },
  {
    name: "the features call to action",
    path: join(import.meta.dir, "../features/features-page/components/FeaturesCta.tsx"),
  },
  { name: "the legal copy", path: join(import.meta.dir, "../pages/legalCopy.ts") },
];

/** The files that state the trial length as text, because they cannot import the constant. */
const LENGTH_SOURCES = new Set([
  "the landing hero",
  "the landing FAQ",
  "the page metadata",
  "public/llms.txt",
  "the app-download page",
  "the use-case page",
  "the service-business use case",
  "the legal copy",
]);

/** The pricing files must take the number from TRIAL_DAYS, never spell it out. */
const PRICING_SOURCES = new Set(PRICING_SOURCE_FILES.map((file) => file.name));

const OLD_TRIAL_LENGTH = [/90[\s-]?days?/i, /\b3[\s-]?months?\b/i, /\bthree months\b/i];

function sourceText(path: string): string {
  return readFileSync(path, "utf8");
}

describe("public trial copy", () => {
  it("pins the single trial constant at 180 days", () => {
    expect(TRIAL_DAYS).toBe(180);
    expect(sourceText(join(import.meta.dir, "../config/trial.ts"))).toMatch(
      /export const TRIAL_DAYS = 180;/,
    );
  });

  it.each(SOURCES)("$name never claims 90 days or 3 months", ({ path }) => {
    const text = sourceText(path);

    for (const stale of OLD_TRIAL_LENGTH) {
      expect(text).not.toMatch(stale);
    }
  });

  it.each(SOURCES.filter((source) => LENGTH_SOURCES.has(source.name)))(
    "$name states the same 180-day trial as TRIAL_DAYS",
    ({ path }) => {
      expect(sourceText(path)).toMatch(new RegExp(`\\b${TRIAL_DAYS}\\b`));
    },
  );

  it("keeps every length/pricing source name matched to a real source entry", () => {
    const names = new Set(SOURCES.map((source) => source.name));
    for (const name of [...LENGTH_SOURCES, ...PRICING_SOURCES]) {
      expect(names.has(name), `${name} is a declared source`).toBe(true);
    }
  });

  it.each(SOURCES.filter((source) => PRICING_SOURCES.has(source.name)))(
    "$name never hardcodes the trial length",
    ({ path }) => {
      expect(sourceText(path)).not.toMatch(/\b180\b/);
    },
  );

  it("pins the pricing page title and description to the 180-day trial", () => {
    expect(PRICING_PAGE.title).toBe(`Start free for ${TRIAL_DAYS} days | Fenzit`);
    expect(PRICING_PAGE.title).toBe("Start free for 180 days | Fenzit");
    expect(PRICING_PAGE.description).toContain(`${TRIAL_DAYS} days`);
    expect(PRICING_PAGE.description).toContain("180 days");
    expect(PRICING_PAGE.description.length).toBeGreaterThanOrEqual(25);
    expect(PRICING_PAGE.description.length).toBeLessThanOrEqual(160);
  });

  it("pricing copy builds the trial length from TRIAL_DAYS", () => {
    const text = sourceText(join(import.meta.dir, "../features/pricing/pricingCopy.ts"));
    expect(text).toContain('from "../../config/trial"');
    expect(text).toContain("${TRIAL_DAYS}");
  });

  it("features and attendance copy build the trial length from TRIAL_DAYS", () => {
    const page = sourceText(join(import.meta.dir, "../pages/FeaturesPage.tsx"));
    expect(page).toContain('from "../config/trial"');
    expect(page).toContain("{TRIAL_DAYS} days");
    expect(page).not.toMatch(/\b180\b/);

    const cta = sourceText(
      join(import.meta.dir, "../features/features-page/components/FeaturesCta.tsx"),
    );
    expect(cta).toContain('from "../../../config/trial"');
    expect(cta).toContain("{TRIAL_DAYS} days");
    expect(cta).not.toMatch(/\b180\b/);

    const attendance = sourceText(join(import.meta.dir, "../pages/AttendancePage.tsx"));
    expect(attendance).toContain('from "../config/trial"');
    expect(attendance).toContain("{TRIAL_DAYS} days");
    expect(attendance).not.toMatch(/\b180\b/);
  });
});
