import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { cleanup, render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { renderPage } from "../entry-server";
import { invalidateIdentityCache } from "../features/admin/identityCache";
import { writeSession } from "../services/session";
import { ruleDeclarations } from "../testing/cssRules";
import { hasRawColour, readCssModule } from "../testing/cssSource";
import { PUBLIC_PAGES } from "./pageMeta";
import { RootLayout } from "./RootLayout";
import { RouteError } from "./RouteError";
import { routes } from "./routes";

// The shared skip link is the first keyboard stop on every public route and
// points at that page's one focusable main landmark. The console keeps its
// own `#console-content` skip link, so the public one must stay out of /admin.

const FOCUSABLE_SELECTOR = [
  "a[href]",
  "area[href]",
  "button:not([disabled])",
  'input:not([disabled]):not([type="hidden"])',
  "select:not([disabled])",
  "textarea:not([disabled])",
  "summary",
  '[tabindex]:not([tabindex="-1"])',
].join(", ");

const PUBLIC_ROUTE_PATHS = [
  "/",
  ...PUBLIC_PAGES.map((page) => page.path),
  "/login",
  "/does-not-exist",
];

const PRERENDERED_PATHS = ["/", ...PUBLIC_PAGES.map((page) => page.path)];

// Every page module that styles the public `<main>` target, including the
// full-page recovery screen. Activating the skip link scrolls the target to
// the top of the viewport, so each main needs to clear the sticky header.
const PUBLIC_MAIN_STYLESHEETS = [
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
];

const originalFetch = globalThis.fetch;
beforeAll(() => {
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    throw new TypeError(`offline in tests: ${String(input)}`);
  }) as unknown as typeof fetch;
});

afterAll(() => {
  globalThis.fetch = originalFetch;
});

beforeEach(() => {
  invalidateIdentityCache();
});

afterEach(() => {
  cleanup();
  sessionStorage.clear();
});

function renderAt(path: string): void {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(<RouterProvider router={router} />);
}

function assertSkipLinkAndMain(path: string): void {
  const skipLink = screen.getByRole("link", { name: "Skip to main content" });
  expect(skipLink.getAttribute("href"), `${path} skip link target`).toBe("#main");
  expect(
    screen.getAllByRole("link", { name: "Skip to main content" }),
    `${path} has one skip link`,
  ).toHaveLength(1);

  const firstFocusable = document.querySelector(FOCUSABLE_SELECTOR);
  expect(firstFocusable, `${path} first focusable is the skip link`).toBe(skipLink);

  const mains = document.querySelectorAll("main");
  expect(mains, `${path} has one main landmark`).toHaveLength(1);
  const main = mains[0];
  expect(main.id, `${path} main id`).toBe("main");
  expect(main.getAttribute("tabindex"), `${path} main is programmatically focusable`).toBe("-1");
  expect(document.querySelectorAll("#main"), `${path} main id is unique`).toHaveLength(1);
  expect(document.getElementById("main"), `${path} skip link target exists`).toBe(main);
}

describe("public skip link and main target", () => {
  it.each(PUBLIC_MAIN_STYLESHEETS)("%s offsets the main target below the sticky header", (file) => {
    const css = readCssModule(import.meta.dir, file);
    const scrollMargin = ruleDeclarations(css, ".main")["scroll-margin-top"] ?? "";
    const match =
      /^calc\(\s*var\(--header-h,\s*var\(--layout-app-bar-h\)\)\s*\+\s*var\((--[\w-]+)\)\s*\)$/.exec(
        scrollMargin,
      );
    expect(match, `${file} scroll-margin-top`).not.toBeNull();
    expect(match?.[1]).toBe("--space-10");
  });

  it.each(PUBLIC_MAIN_STYLESHEETS)(
    "%s clears the UA outline when the main skip target takes focus",
    (file) => {
      const css = readCssModule(import.meta.dir, file);
      expect(ruleDeclarations(css, ".main:focus").outline).toBe("none");
    },
  );

  it("keeps SkipLink's visible focus ring while main clears its outline on focus", () => {
    const skipCss = readCssModule(import.meta.dir, "../components/ui/SkipLink.module.css");
    const focusVisible = ruleDeclarations(skipCss, ".skipLink:focus-visible");
    expect(focusVisible.outline).toBe("2px solid var(--color-border-focus)");
    expect(focusVisible["outline-offset"]).toBe("2px");
  });

  it("hides SkipLink offscreen and reveals it when focused", () => {
    const css = readCssModule(import.meta.dir, "../components/ui/SkipLink.module.css");
    const base = ruleDeclarations(css, ".skipLink");
    expect(base.position).toBe("fixed");
    expect(base.transform).toMatch(/^translateY\(calc\(-100%/);

    const focus = ruleDeclarations(css, ".skipLink:focus");
    expect(focus.transform).toBe("translateY(0)");
  });

  it("gives SkipLink a 44px target, a visible focus ring and a layer above the header", () => {
    const css = readCssModule(import.meta.dir, "../components/ui/SkipLink.module.css");
    const base = ruleDeclarations(css, ".skipLink");
    expect(base["min-height"]).toBe("var(--touch-min)");

    const focusVisible = ruleDeclarations(css, ".skipLink:focus-visible");
    expect(focusVisible.outline).toBe("2px solid var(--color-border-focus)");
    expect(focusVisible["outline-offset"]).toBe("2px");

    const headerCss = readCssModule(
      import.meta.dir,
      "../features/landing/components/Header.module.css",
    );
    const header = ruleDeclarations(headerCss, ".header");
    expect(Number(base["z-index"])).toBeGreaterThan(Number(header["z-index"]));
  });

  it("styles SkipLink from tokens only, with no raw colours", () => {
    const css = readCssModule(import.meta.dir, "../components/ui/SkipLink.module.css");
    expect(hasRawColour(css)).toBe(false);

    const base = ruleDeclarations(css, ".skipLink");
    for (const property of [
      "top",
      "left",
      "min-height",
      "padding",
      "border",
      "border-radius",
      "background",
      "color",
      "box-shadow",
      "font-size",
      "font-weight",
      "line-height",
      "letter-spacing",
      "transform",
    ]) {
      expect(base[property], `${property} uses a design token`).toContain("var(--");
    }
  });

  it("renders the skip link and focusable main in every prerendered page's HTML", async () => {
    for (const path of PRERENDERED_PATHS) {
      const html = await renderPage(path);
      const skipLinks = html.match(/<a\b[^>]*href="#main"[^>]*>Skip to main content<\/a>/g);
      expect(skipLinks?.length, `${path} has one pre-rendered skip link`).toBe(1);
      expect(html.split('id="main"').length - 1, `${path} has one main id`).toBe(1);
      const mainTag = html.match(/<main\b[^>]*>/)?.[0] ?? "";
      expect(mainTag, `${path} main is the #main target`).toContain('id="main"');
      expect(mainTag, `${path} main takes programmatic focus`).toContain('tabindex="-1"');
    }
  });

  it.each(PUBLIC_ROUTE_PATHS)("%s shows the skip link as the first focusable", async (path) => {
    renderAt(path);
    await screen.findByRole("heading", { level: 1 }, { timeout: 4000 });
    assertSkipLinkAndMain(path);
  });

  it("renders the skip link and focusable main on a full-page public route error", async () => {
    const router = createMemoryRouter(
      [
        {
          path: "*",
          loader: () => {
            throw new Response(null, { status: 500 });
          },
          element: <p>Loaded</p>,
          errorElement: <RouteError />,
          HydrateFallback: () => <p>Loading</p>,
        },
      ],
      { initialEntries: ["/pricing"] },
    );
    render(<RouterProvider router={router} />);
    await screen.findByRole("heading", { name: "This page did not finish loading." });
    assertSkipLinkAndMain("/pricing error");
  });

  it("keeps /administrator a public route with the shared skip link and one #main", async () => {
    renderAt("/administrator");
    await screen.findByRole("heading", { level: 1 }, { timeout: 4000 });
    assertSkipLinkAndMain("/administrator");
  });

  it.each(["/admin", "/admin/", "/admin/company/payroll"])(
    "keeps the public skip link out of the root shell on %s",
    (path) => {
      const router = createMemoryRouter(
        [
          {
            element: <RootLayout />,
            children: [{ path: "*", element: <p>Console page</p> }],
          },
        ],
        { initialEntries: [path] },
      );
      render(<RouterProvider router={router} />);
      expect(screen.queryByRole("link", { name: "Skip to main content" })).toBeNull();
      expect(document.querySelectorAll('a[href="#main"]')).toHaveLength(0);
    },
  );

  it("does not add the public skip link to the console's own failure view", async () => {
    writeSession({ token: "tok-1", name: "Ravi" });
    renderAt("/admin");
    expect(
      await screen.findByRole(
        "heading",
        { name: /couldn't check your account/i },
        { timeout: 4000 },
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Skip to main content" })).toBeNull();
    expect(document.querySelectorAll('a[href="#main"]')).toHaveLength(0);
  });

  it("keeps the public skip link out of a full-page console error", async () => {
    const router = createMemoryRouter(
      [
        {
          path: "*",
          loader: () => {
            throw new Response(null, { status: 500 });
          },
          element: <p>Loaded</p>,
          errorElement: <RouteError />,
          HydrateFallback: () => <p>Loading</p>,
        },
      ],
      { initialEntries: ["/admin"] },
    );
    render(<RouterProvider router={router} />);
    await screen.findByRole("heading", { name: "This page did not finish loading." });
    expect(screen.queryByRole("link", { name: "Skip to main content" })).toBeNull();
  });
});
