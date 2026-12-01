import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "bun:test";

// The public trial copy moved from 90 days to 180 days. Search and AI answers
// quote these pages, so the old claim must not survive in any of them, and the
// pages that state the trial length must still state it.
const SOURCES = [
  {
    name: "the landing hero",
    path: join(import.meta.dir, "../features/landing/components/Hero.tsx"),
  },
  {
    name: "the landing FAQ",
    path: join(import.meta.dir, "../features/landing/components/Faq.tsx"),
  },
  {
    name: "the pricing after-trial block",
    path: join(import.meta.dir, "../features/pricing/components/AfterTrial.tsx"),
  },
  { name: "the page metadata", path: join(import.meta.dir, "pageMeta.ts") },
  { name: "public/llms.txt", path: join(import.meta.dir, "../../public/llms.txt") },
  // The rest of the public and legal copy that states (or used to state) the
  // trial length. The guard used to scan five files and would have let a
  // stale "90 days" back into the terms of service or the app page.
  {
    name: "the app-download page",
    path: join(import.meta.dir, "../features/landing/components/GetApp.tsx"),
  },
  {
    name: "the pricing hero",
    path: join(import.meta.dir, "../features/pricing/components/PricingHero.tsx"),
  },
  {
    name: "the pricing plan cards",
    path: join(import.meta.dir, "../features/pricing/components/PlanCards.tsx"),
  },
  {
    name: "the pricing trial overview",
    path: join(import.meta.dir, "../features/pricing/components/TrialOverview.tsx"),
  },
  {
    name: "the pricing savings calculator",
    path: join(import.meta.dir, "../features/pricing/components/SavingsCalculator.tsx"),
  },
  {
    name: "the pricing content",
    path: join(import.meta.dir, "../features/pricing/pricingContent.ts"),
  },
  {
    name: "the use-case page",
    path: join(import.meta.dir, "../features/use-case/components/UseCasePage.tsx"),
  },
  {
    name: "the service-business use case",
    path: join(import.meta.dir, "../features/use-case/content/serviceBusiness.ts"),
  },
  { name: "the attendance page", path: join(import.meta.dir, "../pages/AttendancePage.tsx") },
  { name: "the legal copy", path: join(import.meta.dir, "../pages/legalCopy.ts") },
];

/** The sources whose copy actually states the trial length — the others only
 *  have to stay free of the old claim. */
const LENGTH_SOURCES = new Set([
  "the landing hero",
  "the landing FAQ",
  "the pricing after-trial block",
  "the page metadata",
  "public/llms.txt",
  "the pricing hero",
  "the pricing plan cards",
  "the pricing trial overview",
  "the pricing content",
  "the use-case page",
  "the service-business use case",
  "the attendance page",
  "the legal copy",
]);

const OLD_TRIAL_LENGTH = [/90[\s-]?days?/i, /\b3[\s-]?months?\b/i, /\bthree months\b/i];

function sourceText(path: string): string {
  return readFileSync(path, "utf8");
}

describe("public trial copy", () => {
  it.each(SOURCES)("$name never claims 90 days or 3 months", ({ path }) => {
    const text = sourceText(path);

    for (const stale of OLD_TRIAL_LENGTH) {
      expect(text).not.toMatch(stale);
    }
  });

  it.each(SOURCES.filter((source) => LENGTH_SOURCES.has(source.name)))(
    "$name states the 180-day trial",
    ({ path }) => {
      expect(sourceText(path)).toMatch(/\b180\b/);
    },
  );
});
