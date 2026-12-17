import { readFile } from "node:fs/promises";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "bun:test";
import { cleanup, render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { PUBLIC_PAGES } from "./pageMeta";
import { routes } from "./routes";

// Public copy is quoted by search and AI answers. Guard the rendered text, the page
// titles/descriptions and the static llms/index prose so a stale launch claim, old trial
// length or the retired "technician" label cannot ship again. Internal route paths such as
// /technician-tracking-software stay allowed: only visible prose is checked.

const BANNED_PUBLIC_COPY: Array<{ name: string; pattern: RegExp }> = [
  { name: "pre-launch copy", pattern: /early access|waitlist|launching 2026|coming soon/i },
  { name: "stale trial length", pattern: /90[\s-]?days?/i },
  { name: "stale trial length", pattern: /\b3[\s-]?months?\b/i },
  { name: "stale trial length", pattern: /\bthree months\b/i },
  { name: "the retired technician label", pattern: /\btechnicians?\b/i },
];

const RENDERED_PUBLIC_PATHS = [
  "/",
  ...PUBLIC_PAGES.map((page) => page.path).filter((path) => path !== "/pricing"),
  "/login",
  "/does-not-exist",
];

function assertCleanCopy(label: string, text: string): void {
  for (const { name, pattern } of BANNED_PUBLIC_COPY) {
    const match = text.match(pattern);
    expect(match, `${label} contains ${name}: ${match?.[0] ?? ""}`).toBeNull();
  }
}

function stripUrlsAndPaths(text: string): string {
  return text.replace(/https?:\/\/\S+/g, " ").replace(/\/[a-z0-9][a-z0-9\-/]*/gi, " ");
}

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

const originalFetch = globalThis.fetch;
beforeAll(() => {
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    throw new TypeError(`offline in tests: ${String(input)}`);
  }) as unknown as typeof fetch;
});

afterAll(() => {
  globalThis.fetch = originalFetch;
});

afterEach(() => {
  cleanup();
});

function renderAt(path: string): void {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(<RouterProvider router={router} />);
}

describe("public copy guards", () => {
  it.each(RENDERED_PUBLIC_PATHS)("renders %s without banned claims or labels", async (path) => {
    renderAt(path);
    await screen.findByRole("heading", { level: 1 }, { timeout: 3000 });

    const bodyText = document.body.textContent ?? "";
    assertCleanCopy(`${path} visible copy`, bodyText);
    assertCleanCopy(`${path} title`, document.title);

    const descriptions = Array.from(
      document.querySelectorAll('meta[name="description"], meta[property="og:description"]'),
    ).map((meta) => meta.getAttribute("content") ?? "");
    for (const description of descriptions) {
      assertCleanCopy(`${path} meta description`, description);
    }
  });

  it("keeps every public page title and description free of banned claims or labels", () => {
    for (const page of PUBLIC_PAGES) {
      assertCleanCopy(`${page.path} metadata`, `${page.title} ${page.description}`);
    }
  });

  it("keeps the home page head metadata free of banned claims or labels", async () => {
    const template = await readFile(new URL("../../index.html", import.meta.url), "utf8");
    const title = template.match(/<title>([\s\S]*?)<\/title>/i)?.[1] ?? "";
    assertCleanCopy("index.html title", title);
    for (const attrs of metaTags(template)) {
      const isDescription =
        (attrs.name !== undefined &&
          ["description", "twitter:description"].includes(attrs.name.toLowerCase())) ||
        (attrs.property !== undefined && attrs.property.toLowerCase() === "og:description");
      if (isDescription && attrs.content !== undefined) {
        assertCleanCopy("index.html meta description", attrs.content);
      }
    }
  });

  it("keeps llms.txt prose free of banned claims or labels once URLs and paths are stripped", async () => {
    const llms = await readFile(new URL("../../public/llms.txt", import.meta.url), "utf8");
    assertCleanCopy("llms.txt prose", stripUrlsAndPaths(llms));
    // The internal route itself is allowed, and still linked.
    expect(llms).toContain("/technician-tracking-software");
  });
});
