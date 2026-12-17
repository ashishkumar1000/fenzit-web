import { readFile } from "node:fs/promises";
import { describe, expect, it } from "bun:test";
import { DOWNLOAD_APP_PAGE, PUBLIC_PAGES } from "./pageMeta";

// Site-wide head invariants over hand-edited data: the titles and descriptions must stay
// distinct and inside the display budgets, and the site stays region-neutral — it is built for
// everyone, so a reverted "Indian teams" or an "areaServed": "IN" must fail here, not ship.
// The site is a live product: a reverted "Launching 2026", an early-access remnant, or a
// "coming soon" claim (the iOS app is live) must fail here too.

const FORBIDDEN_LAUNCH_COPY = /early access|waitlist|launching 2026|coming soon/i;

/** Reads `<meta>` tags attribute-tolerantly, so attribute order, quote style and spacing do not matter. */
function metaTags(html: string): Array<Record<string, string>> {
  const tags = html.match(/<meta\b[^>]*>/gi) ?? [];
  return tags.map((tag) => {
    const attrs: Record<string, string> = {};
    const pattern = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g;
    for (const match of tag.matchAll(pattern)) {
      attrs[match[1].toLowerCase()] = match[2] ?? match[3] ?? match[4] ?? "";
    }
    return attrs;
  });
}

function metaTagsWith(
  html: string,
  attribute: "name" | "property",
  value: string,
): Array<Record<string, string>> {
  return metaTags(html).filter((attrs) => attrs[attribute]?.toLowerCase() === value.toLowerCase());
}

/** Site paths linked from llms.txt, with trailing sentence punctuation stripped from the URLs. */
function llmsSitePaths(llms: string): string[] {
  const urls = llms.match(/https:\/\/fenzit\.com(?:\/[^\s)\]`"'<>]*)?/g) ?? [];
  return urls
    .map((url) => url.slice("https://fenzit.com".length).replace(/[.,;:!?]+$/, ""))
    .filter((path) => path !== "" && path !== "/sitemap.xml");
}

describe("PUBLIC_PAGES", () => {
  it("keeps every title distinct and within the 60-character display budget", () => {
    const titles = PUBLIC_PAGES.map((page) => page.title);
    expect(titles.filter((title, index) => titles.indexOf(title) !== index)).toEqual([]);
    for (const title of titles) {
      expect(title.length).toBeLessThanOrEqual(60);
    }
  });

  it("keeps every description distinct and within Bing's 25–160 character rule", () => {
    const descriptions = PUBLIC_PAGES.map((page) => page.description);
    expect(
      descriptions.filter((description, index) => descriptions.indexOf(description) !== index),
    ).toEqual([]);
    for (const page of PUBLIC_PAGES) {
      expect(
        page.description.length,
        `${page.path} description must be at least 25 characters (Bing's 25–160 rule)`,
      ).toBeGreaterThanOrEqual(25);
      expect(
        page.description.length,
        `${page.path} description must be at most 160 characters (Bing's 25–160 rule)`,
      ).toBeLessThanOrEqual(160);
    }
  });

  it("carries no region markers in any title or description", () => {
    for (const page of PUBLIC_PAGES) {
      expect(/india/i.test(`${page.title} ${page.description}`)).toBe(false);
    }
  });

  it("carries no pre-launch or coming-soon copy in any title or description", () => {
    for (const page of PUBLIC_PAGES) {
      expect(FORBIDDEN_LAUNCH_COPY.test(`${page.title} ${page.description}`)).toBe(false);
    }
  });

  it("keeps the home template free of stale copy, with both app stores in the structured data", async () => {
    const template = await readFile(new URL("../../index.html", import.meta.url), "utf8");
    expect(FORBIDDEN_LAUNCH_COPY.test(template)).toBe(false);

    const block = template.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)?.[1];
    if (!block) throw new Error("index.html has no application/ld+json block");
    const graph: Array<Record<string, unknown>> = JSON.parse(block)["@graph"];
    if (!Array.isArray(graph)) throw new Error("index.html ld+json has no @graph array");
    const application = graph.find((node) => node["@type"] === "SoftwareApplication");
    if (!application) throw new Error("the ld+json graph has no SoftwareApplication node");
    expect(application.operatingSystem).toBe("Web, Android, iOS");
  });

  it("points answer engines at both live app stores in llms.txt", async () => {
    const llms = await readFile(new URL("../../public/llms.txt", import.meta.url), "utf8");
    expect(llms).toContain("https://play.google.com/store/apps/details?id=com.fenzit");
    expect(llms).toContain("https://apps.apple.com/app/id6838286809");
    expect(FORBIDDEN_LAUNCH_COPY.test(llms)).toBe(false);
  });

  it("lists every public page in llms.txt and only live site routes", async () => {
    const llms = await readFile(new URL("../../public/llms.txt", import.meta.url), "utf8");
    const paths = llmsSitePaths(llms);
    const uniquePaths = [...new Set(paths)].sort();

    expect(uniquePaths).toEqual(PUBLIC_PAGES.map((page) => page.path).sort());
  });

  // The search-result description is copy a rewrite could strip back to one store while
  // the badges still say both — pin the both-stores wording where it lives.
  it("names both stores in the download page's search-result description", () => {
    expect(DOWNLOAD_APP_PAGE.description).toContain("or the App Store (iPhone)");
  });

  it("keeps the browser chrome colour aligned with the primary token in index.html and the manifest", async () => {
    const tokens = await readFile(new URL("../styles/tokens.css", import.meta.url), "utf8");
    const primary = tokens.match(/--color-primary:\s*(#[0-9a-fA-F]{6});/)?.[1];
    if (!primary) throw new Error("tokens.css has no --color-primary hex value");

    const template = await readFile(new URL("../../index.html", import.meta.url), "utf8");
    const themeColors = metaTagsWith(template, "name", "theme-color");
    expect(themeColors).toHaveLength(1);
    expect(themeColors[0]?.content?.toLowerCase()).toBe(primary.toLowerCase());

    const manifest = JSON.parse(
      await readFile(new URL("../../public/site.webmanifest", import.meta.url), "utf8"),
    ) as { theme_color?: string };
    expect(manifest.theme_color?.toLowerCase()).toBe(primary.toLowerCase());
  });

  it("declares Indian English as the Open Graph locale, once", async () => {
    const template = await readFile(new URL("../../index.html", import.meta.url), "utf8");
    const locales = metaTagsWith(template, "property", "og:locale");
    expect(locales).toHaveLength(1);
    expect(locales[0]?.content).toBe("en_IN");
  });

  it("prerenders every public page in the actual index.html template", async () => {
    const template = await readFile(new URL("../../index.html", import.meta.url), "utf8");
    const block = template.match(
      /<script\b[^>]*\btype\s*=\s*["']speculationrules["'][^>]*>([\s\S]*?)<\/script>/i,
    )?.[1];
    if (!block) throw new Error("index.html has no speculationrules script");
    const rules = JSON.parse(block) as {
      prerender?: Array<{ where?: { href_matches?: unknown }; eagerness?: unknown }>;
    };
    const hrefs = (rules.prerender ?? []).map((rule) => rule.where?.href_matches);
    for (const href of hrefs) {
      expect(typeof href).toBe("string");
    }
    expect([...(hrefs as string[])].sort()).toEqual(PUBLIC_PAGES.map((page) => page.path).sort());
  });

  it("keeps the index.html structured data region-neutral", async () => {
    const template = await readFile(new URL("../../index.html", import.meta.url), "utf8");
    const block = template.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)?.[1];
    if (!block) throw new Error("index.html has no application/ld+json block");

    const graph: Array<Record<string, unknown>> = JSON.parse(block)["@graph"];
    const organization = graph.find((node) => node["@type"] === "Organization");
    if (!organization) throw new Error("the ld+json graph has no Organization node");

    expect("areaServed" in organization).toBe(false);
    expect(organization.contactPoint).toMatchObject({ availableLanguage: ["en"] });
  });
});
