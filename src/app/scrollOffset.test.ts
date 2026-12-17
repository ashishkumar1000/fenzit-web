import { describe, expect, it } from "bun:test";
import { readCssModule, stripCssComments } from "../testing/cssSource";
import { cssRules } from "../testing/cssRules";

// Fragment targets and the #main skip target sit under a sticky header whose
// height grows with wrapped text. Their offsets must follow the measured
// --header-h and fall back to the 56px layout token when JS has not published it.

const DYNAMIC_OFFSET =
  /^calc\(var\(--header-h, var\(--layout-app-bar-h\)\) \+ var\(--space-\d+\)\)$/;
const MAIN_OFFSET = /^calc\(var\(--header-h, var\(--layout-app-bar-h\)\) \+ var\(--space-10\)\)$/;

const PUBLIC_TARGET_STYLESHEETS = [
  "./RouteError.module.css",
  "../pages/HomePage.module.css",
  "../pages/FeaturesPage.module.css",
  "../pages/AttendancePage.module.css",
  "../pages/BookDemoPage.module.css",
  "../pages/LegalPage.module.css",
  "../pages/SimplePage.module.css",
  "../pages/LoginPage.module.css",
  "../pages/NotFoundPage.module.css",
  "../pages/PricingPage.module.css",
  "../features/use-case/components/UseCasePage.module.css",
  "../features/attendance/components/AttendancePitch.module.css",
  "../features/attendance/components/AttendanceSteps.module.css",
  "../features/landing/components/Hero.module.css",
  "../features/landing/components/Features.module.css",
  "../features/landing/components/HowItWorks.module.css",
  "../features/landing/components/Trust.module.css",
  "../features/landing/components/Faq.module.css",
  "../features/landing/components/CallBack.module.css",
  "../features/landing/components/GetApp.module.css",
  "../components/ui/SectionHeading.module.css",
];

function scrollMarginsFor(css: string, selector: string): string[] {
  return cssRules(css)
    .filter((rule) => rule.selectors.includes(selector))
    .map((rule) => rule.declarations["scroll-margin-top"])
    .filter((value): value is string => value !== undefined);
}

describe("public scroll offsets track the measured sticky header", () => {
  it.each(PUBLIC_TARGET_STYLESHEETS)("%s has no fixed-only scroll margin left", (file) => {
    const css = readCssModule(import.meta.dir, file);
    const values = cssRules(css)
      .map((rule) => rule.declarations["scroll-margin-top"])
      .filter((value): value is string => value !== undefined);
    expect(values.length, `${file} declares a target scroll margin`).toBeGreaterThan(0);
    for (const value of values) {
      expect(value, `${file} scroll-margin-top`).toMatch(DYNAMIC_OFFSET);
    }
  });

  it.each([
    "../pages/HomePage.module.css",
    "../pages/FeaturesPage.module.css",
    "../pages/AttendancePage.module.css",
    "../pages/BookDemoPage.module.css",
    "../pages/LegalPage.module.css",
    "../pages/SimplePage.module.css",
    "../pages/LoginPage.module.css",
    "../pages/NotFoundPage.module.css",
    "../pages/PricingPage.module.css",
    "../features/use-case/components/UseCasePage.module.css",
    "./RouteError.module.css",
  ])("%s keeps the #main skip target clear with the larger header offset", (file) => {
    const values = scrollMarginsFor(readCssModule(import.meta.dir, file), ".main");
    expect(values.length, `${file} .main scroll margin`).toBeGreaterThan(0);
    for (const value of values) {
      expect(value, `${file} .main scroll-margin-top`).toMatch(MAIN_OFFSET);
    }
  });

  it.each([
    { file: "../pages/LegalPage.module.css", selectors: [".cardTitle", ".title"] },
    {
      file: "../pages/BookDemoPage.module.css",
      selectors: [".title", ".cardTitle", ".callTitle"],
    },
    { file: "../pages/AttendancePage.module.css", selectors: [".title", ".ctaTitle"] },
    {
      file: "../features/use-case/components/UseCasePage.module.css",
      selectors: [".title", ".ctaTitle"],
    },
    { file: "../pages/SimplePage.module.css", selectors: [".title"] },
    { file: "../pages/FeaturesPage.module.css", selectors: [".title"] },
    { file: "../components/ui/SectionHeading.module.css", selectors: [".title"] },
    {
      file: "../features/attendance/components/AttendancePitch.module.css",
      selectors: [".problemBand", ".leaveBand"],
    },
    {
      file: "../features/attendance/components/AttendanceSteps.module.css",
      selectors: [".section"],
    },
    {
      file: "../features/landing/components/Hero.module.css",
      selectors: [".section", ".title"],
    },
    { file: "../features/landing/components/Features.module.css", selectors: [".section"] },
    { file: "../features/landing/components/HowItWorks.module.css", selectors: [".section"] },
    { file: "../features/landing/components/Trust.module.css", selectors: [".section"] },
    { file: "../features/landing/components/Faq.module.css", selectors: [".section"] },
    { file: "../features/landing/components/CallBack.module.css", selectors: [".section"] },
    { file: "../features/landing/components/GetApp.module.css", selectors: [".section"] },
  ])("offsets hash-target elements in $file", ({ file, selectors }) => {
    const css = readCssModule(import.meta.dir, file);
    for (const selector of selectors) {
      const values = scrollMarginsFor(css, selector);
      expect(values.length, `${file} ${selector} scroll margin`).toBeGreaterThan(0);
      for (const value of values) {
        expect(value, `${file} ${selector} scroll-margin-top`).toMatch(DYNAMIC_OFFSET);
      }
    }
  });

  it("does not add a global scroll-padding-top workaround", () => {
    const css = stripCssComments(readCssModule(import.meta.dir, "../styles/global.css"));
    expect(css).not.toContain("scroll-padding-top");
  });
});
