import { readFileSync } from "node:fs";
import { describe, expect, it } from "bun:test";
import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { APP_STORE_URL, PLAY_STORE_URL } from "../config/appStores";
import { ruleDeclarations } from "../testing/cssRules";
import { readCssModule } from "../testing/cssSource";
import { FeaturesPage } from "./FeaturesPage";

const COMPONENTS = "../features/features-page/components";
const FORCED_COLORS = "@media (forced-colors: active)";

const OWNER_LINES = [
  "Create a job from a skill, a customer and one or more employees.",
  "See the job list and each job's details, with live status.",
  "Save customers, with address search and a map pin.",
  "Open directions to a customer's address in one tap.",
  "Invite employees and see their skills.",
  "Get live notifications, with a link to the job.",
  "Get PDF reports for jobs and attendance.",
  "Turn on attendance, with office locations, working hours, weekly offs and holidays.",
  "See who is in today on a live daily dashboard.",
  "See a monthly attendance report for each person.",
  "Correct a day's attendance, with a record of the change.",
  "Approve, revoke or apply for leave, including on someone's behalf.",
];

const EMPLOYEE_LINES = [
  "See today's jobs and the steps for each one.",
  "Record location at the steps that need it.",
  "Add photos and the customer's signature.",
  "Check in and out, and see your own month.",
  "Apply for leave, and see your leave history.",
];

const PLATFORM_LINES = [
  "Sign in with your phone number and a one-time code.",
  "Updates appear live.",
  "Each company sees only its own jobs, attendance, people and reports.",
];

const CTA_LINKS = [
  { name: "See attendance and leave in detail", href: "/attendance" },
  { name: "Track field jobs live", href: "/field-job-tracking" },
  { name: "See pricing", href: "/pricing" },
];

function renderPage() {
  return render(
    <MemoryRouter>
      <FeaturesPage />
    </MemoryRouter>,
  );
}

function listTexts(list: HTMLElement): string[] {
  return within(list)
    .getAllByRole("listitem")
    .map((item) => item.textContent?.trim() ?? "");
}

describe("FeaturesPage: approved copy and structure", () => {
  it("keeps one h1 with the approved two-tone accessible name", () => {
    renderPage();

    const main = screen.getByRole("main");
    expect(
      within(main).getByRole("heading", { level: 1, name: "Everything Fenzit does today" }),
    ).toBeInTheDocument();
  });

  it("keeps the approved section headings, leads, and no card subheadings", () => {
    renderPage();
    const main = screen.getByRole("main");

    expect(
      within(main)
        .getAllByRole("heading", { level: 2 })
        .map((heading) => heading.textContent),
    ).toEqual(["For owners", "For employees", "Platform", "See it working for your team"]);
    expect(within(main).queryAllByRole("heading", { level: 3 })).toHaveLength(0);

    for (const lead of [
      "Create jobs, save customers, and run attendance and leave.",
      "Today's jobs, proof of work, attendance and leave from the Fenzit app.",
      "Sign-in, live updates, and each company's own data.",
    ]) {
      expect(within(main).getByText(lead)).toBeInTheDocument();
    }
  });

  it("keeps all 20 feature lines verbatim in order across four semantic lists", () => {
    renderPage();
    const main = screen.getByRole("main");

    const lists = within(main).getAllByRole("list");
    expect(lists).toHaveLength(4);
    expect(lists.map(listTexts)).toEqual([
      OWNER_LINES,
      EMPLOYEE_LINES,
      PLATFORM_LINES,
      CTA_LINKS.map((link) => link.name),
    ]);
  });

  it("keeps the static trial eyebrow, only 180 days, and no live regions or retired section", () => {
    renderPage();
    const main = screen.getByRole("main");
    const eyebrow = within(main).getByText("180 days free · DPIIT Recognised Startup");

    expect(eyebrow.tagName).toBe("P");
    expect(main.querySelectorAll('[role="status"], [role="alert"], [aria-live]')).toHaveLength(0);
    expect(main.textContent?.match(/180 days/g)).toHaveLength(2);
    expect(main.textContent).not.toMatch(/not in the app yet/i);
    expect(readFileSync(`${import.meta.dir}/FeaturesPage.tsx`, "utf8")).not.toContain("NOT_YET");
  });

  it("points the three CTA links at the right public pages and never back at /features", () => {
    renderPage();
    const main = screen.getByRole("main");

    for (const link of CTA_LINKS) {
      expect(within(main).getByRole("link", { name: link.name })).toHaveAttribute(
        "href",
        link.href,
      );
    }
    for (const anchor of main.querySelectorAll("a")) {
      expect(anchor.getAttribute("href")).not.toBe("/features");
    }
  });
});

describe("FeaturesPage: decorative art and official store badges", () => {
  it("hides every inline SVG from assistive tech and keeps text out of illustrations", () => {
    renderPage();
    const main = screen.getByRole("main");
    const svgs = main.querySelectorAll("svg");

    expect(svgs.length).toBeGreaterThan(0);
    for (const svg of svgs) {
      expect(svg.getAttribute("aria-hidden")).toBe("true");
      expect(svg.getAttribute("focusable")).toBe("false");
      expect(svg.querySelector("text")).toBeNull();
    }
  });

  it("uses only the four official store badge images, each named by its link", () => {
    renderPage();
    const main = screen.getByRole("main");
    const images = main.querySelectorAll("img");

    expect(images).toHaveLength(4);
    for (const image of images) {
      expect(image.getAttribute("alt")).toBe("");
    }
    const playName = "Get Fenzit on Google Play (opens the Play Store)";
    const appStoreName = "Download Fenzit on the App Store (opens the App Store)";
    for (const [name, href] of [
      [playName, PLAY_STORE_URL],
      [appStoreName, APP_STORE_URL],
    ]) {
      const links = within(main).getAllByRole("link", { name });
      expect(links).toHaveLength(2);
      for (const anchor of links) {
        expect(anchor).toHaveAttribute("href", href);
        expect(anchor).toHaveAttribute("target", "_blank");
        expect(anchor).toHaveAttribute("rel", "noopener noreferrer");
      }
    }
    const cta = within(main).getByRole("region", { name: "See it working for your team" });
    expect(within(cta).getByRole("link", { name: playName })).toHaveAttribute(
      "href",
      PLAY_STORE_URL,
    );
    expect(within(cta).getByRole("link", { name: appStoreName })).toHaveAttribute(
      "href",
      APP_STORE_URL,
    );
  });
});

describe("FeaturesPage: stylesheet contracts", () => {
  const pageCss = readCssModule(import.meta.dir, "FeaturesPage.module.css");

  it("keeps the h1 free of auto hyphenation and tuned to fit 320px without a stray line", () => {
    const title = ruleDeclarations(pageCss, ".title");
    expect(title.hyphens).toBeUndefined();
    expect(title["font-size"]).toBe("var(--font-size-2xl)");
    expect(
      ruleDeclarations(pageCss, ".title", { media: "@media (min-width: 360px)" })["font-size"],
    ).toBe("var(--font-size-3xl)");
    expect(
      ruleDeclarations(pageCss, ".title", { media: "@media (min-width: 768px)" })["font-size"],
    ).toBe("var(--font-size-4xl)");
  });

  it("balances owners card copy so no card ends on a single-word line", () => {
    const css = readCssModule(import.meta.dir, `${COMPONENTS}/FeaturesOwners.module.css`);
    expect(ruleDeclarations(css, ".text")["text-wrap"]).toBe("balance");
  });

  it("gives CTA links a 44px target and the inverse on-primary focus ring", () => {
    const css = readCssModule(import.meta.dir, `${COMPONENTS}/FeaturesCta.module.css`);
    expect(ruleDeclarations(css, ".link")["min-height"]).toBe("var(--touch-min)");
    const focus = ruleDeclarations(css, ".link:focus-visible");
    expect(focus.outline).toBe("2px solid var(--color-on-primary)");
    expect(focus["outline-offset"]).toBe("2px");
    expect(ruleDeclarations(css, ".panel", { media: FORCED_COLORS })["border-color"]).toBe(
      "CanvasText",
    );
  });

  it("keeps the decorative CTA art out of hit testing and forced colors", () => {
    const css = readCssModule(import.meta.dir, `${COMPONENTS}/FeaturesCtaArt.module.css`);
    expect(ruleDeclarations(css, ".art")["pointer-events"]).toBe("none");
    expect(ruleDeclarations(css, ".art", { media: FORCED_COLORS }).display).toBe("none");
  });

  it("keeps forced-colors mappings and boundaries across the features art and sections", () => {
    const read = (file: string) =>
      readCssModule(import.meta.dir, `${COMPONENTS}/${file}.module.css`);

    for (const [file, selector] of [
      ["FeaturesHeroArt", ".art"],
      ["FeaturesTeamArt", ".art"],
      ["FeaturesOwnerMotifs", ".motif"],
      ["FeaturesPlatformMotifs", ".motif"],
    ]) {
      const forced = ruleDeclarations(read(file), selector, { media: FORCED_COLORS });
      expect(forced["--feat-ink"], file).toBe("CanvasText");
      expect(forced["--feat-line"], file).toBe("CanvasText");
    }
    for (const file of ["FeaturesHeroArt", "FeaturesTeamArt"]) {
      const forced = read(file);
      expect(ruleDeclarations(forced, ".backdrop", { media: FORCED_COLORS }).display).toBe("none");
    }
    expect(ruleDeclarations(pageCss, ".backdrop", { media: FORCED_COLORS }).display).toBe("none");
    expect(
      ruleDeclarations(read("FeaturesEmployees"), ".backdrop", { media: FORCED_COLORS }).display,
    ).toBe("none");
    expect(
      ruleDeclarations(read("FeaturesOwners"), ".stage", { media: FORCED_COLORS }).border,
    ).toBe("1px solid CanvasText");
    expect(
      ruleDeclarations(read("FeaturesOwners"), ".tile", { media: FORCED_COLORS })["border-color"],
    ).toBe("CanvasText");
    expect(
      ruleDeclarations(read("FeaturesPlatform"), ".stage", { media: FORCED_COLORS }).border,
    ).toBe("1px solid CanvasText");
    const ctaCss = readCssModule(import.meta.dir, `${COMPONENTS}/FeaturesCta.module.css`);
    expect(
      ruleDeclarations(ctaCss, ".link:focus-visible", { media: FORCED_COLORS })["outline-color"],
    ).toBe("Highlight");
  });
});
