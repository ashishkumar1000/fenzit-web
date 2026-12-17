import { afterAll, afterEach, beforeAll, describe, expect, it } from "bun:test";
import { cleanup, render, screen, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { clearSession } from "../services/session";
import { routes } from "./routes";

// Public navigation must keep its promise: every internal hash link lands on
// an element that exists, the shared header qualifies home-page section links,
// and every public page has one main landmark, one h1, a descending outline
// and unique ids. `/pricing` is intentionally left out of this stable set.
const STABLE_PUBLIC_ROUTES: string[] = [
  "/",
  "/features",
  "/attendance",
  "/privacy-policy",
  "/login",
  "/does-not-exist",
  "/employee-attendance-app",
];

// These routes render the shared marketing Header and Footer. The minimal
// login and 404 screens intentionally render neither landmark.
const SHARED_CHROME_ROUTES = new Set([
  "/",
  "/features",
  "/attendance",
  "/privacy-policy",
  "/employee-attendance-app",
]);

const HOME_SECTION_IDS = ["how-it-works", "features", "faq", "get-app"];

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
  sessionStorage.clear();
  clearSession();
});

function renderAt(path: string): void {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(<RouterProvider router={router} />);
}

async function renderRoute(path: string): Promise<void> {
  cleanup();
  renderAt(path);
  await screen.findByRole("heading", { level: 1 }, { timeout: 4000 });
}

describe("public navigation anchors and hash targets", () => {
  it("resolves every internal hash link across the stable public routes", async () => {
    await renderRoute("/");
    const homeIds = new Set(
      [...document.querySelectorAll("[id]")]
        .map((element) => element.getAttribute("id"))
        .filter((id): id is string => Boolean(id)),
    );

    for (const id of HOME_SECTION_IDS) {
      expect(homeIds.has(id), `Home has section #${id}`).toBe(true);
    }
    expect(homeIds.has("clients"), "removed #clients section is gone").toBe(false);

    for (const path of STABLE_PUBLIC_ROUTES) {
      if (path !== "/") await renderRoute(path);

      const links = [...document.querySelectorAll<HTMLAnchorElement>("a[href]")];
      expect(links.length, `${path} renders links`).toBeGreaterThan(0);
      for (const link of links) {
        const href = link.getAttribute("href") ?? "";
        expect(href, `${path} has no bare # link`).not.toBe("#");

        if (href.startsWith("#")) {
          const id = href.slice(1);
          expect(id.length, `${path} ${href} has a non-empty fragment`).toBeGreaterThan(0);
          expect(
            document.getElementById(id),
            `${path} same-page ${href} resolves to an element`,
          ).not.toBeNull();
        } else if (href.startsWith("/#")) {
          const id = href.slice(2);
          expect(id.length, `${path} ${href} has a non-empty home fragment`).toBeGreaterThan(0);
          expect(homeIds.has(id), `${path} ${href} resolves on Home`).toBe(true);
        }
      }

      expect(
        links.some((link) => link.getAttribute("href") === "#clients"),
        `${path} has no #clients anchor`,
      ).toBe(false);
      expect(
        links.some((link) => link.getAttribute("href") === "/#clients"),
        `${path} has no /#clients anchor`,
      ).toBe(false);
    }
  });

  it("keeps the shared header navigation on real routes with no hash jumps or promo strip", async () => {
    await renderRoute("/features");
    expect(screen.getByRole("heading", { level: 1 })).toBeInTheDocument();

    const navs = screen.getAllByRole("navigation", { name: "Primary" });
    expect(navs).toHaveLength(2);
    const hrefs = (nav: HTMLElement) =>
      within(nav)
        .getAllByRole("link")
        .map((link) => link.getAttribute("href"));
    expect(hrefs(navs[0]!)).toEqual(["/features", "/attendance", "/pricing"]);
    expect(hrefs(navs[1]!)).toEqual([
      "/features",
      "/attendance",
      "/pricing",
      "/app/download",
      "/book-demo",
      "/login",
    ]);
    for (const nav of navs) {
      for (const link of within(nav).getAllByRole("link")) {
        expect(link.getAttribute("href")).not.toContain("/#");
      }
    }
    expect(
      screen.queryByText("The Fenzit app is live on Google Play and the App Store."),
    ).toBeNull();
    expect(document.querySelector('a[href="/#get-app"]')).toBeNull();
  });
});

// happy-dom maps every `<header>` to the banner role, including headers nested
// inside `<main>` or `<article>` that HTML-AAM does not expose as landmarks.
// Compute the real banner/contentinfo landmarks from the DOM the way browsers do.
function scopedLandmarks(tag: "header" | "footer"): Element[] {
  return [...document.querySelectorAll(tag)].filter(
    (element) => element.closest("article, aside, main, nav, section") === null,
  );
}

describe("public page landmarks and heading outline", () => {
  it.each(STABLE_PUBLIC_ROUTES)(
    "%s keeps one main landmark, one h1, a clean heading outline and unique ids",
    async (path) => {
      await renderRoute(path);

      expect(screen.getAllByRole("main"), `${path} has one main landmark`).toHaveLength(1);
      expect(screen.getAllByRole("heading", { level: 1 }), `${path} has one h1`).toHaveLength(1);
      // A complementary landmark nested inside main breaks the top-level
      // landmark rule (axe landmark-complementary-is-top-level).
      expect(document.querySelectorAll("main aside"), `${path} has no aside in main`).toHaveLength(
        0,
      );

      const banners = scopedLandmarks("header");
      const contentinfos = scopedLandmarks("footer");
      expect(banners.length, `${path} has at most one banner`).toBeLessThanOrEqual(1);
      expect(contentinfos.length, `${path} has at most one contentinfo`).toBeLessThanOrEqual(1);
      if (SHARED_CHROME_ROUTES.has(path)) {
        expect(banners, `${path} has the shared header banner`).toHaveLength(1);
        expect(contentinfos, `${path} has the shared footer contentinfo`).toHaveLength(1);
      }

      const levels = [...document.querySelectorAll("h1,h2,h3,h4,h5,h6")].map((heading) =>
        Number(heading.tagName.slice(1)),
      );
      expect(levels[0], `${path} starts its outline with h1`).toBe(1);
      let previous = levels[0] ?? 1;
      for (const level of levels) {
        expect(
          level <= previous + 1,
          `${path} heading outline jumps from h${previous} to h${level}`,
        ).toBe(true);
        previous = level;
      }

      const ids = [...document.querySelectorAll("[id]")]
        .map((element) => element.getAttribute("id"))
        .filter((id): id is string => Boolean(id));
      const duplicates = ids.filter((id, index) => ids.indexOf(id) !== index);
      expect(duplicates, `${path} has no duplicate ids`).toEqual([]);
    },
  );
});
