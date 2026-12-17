import { afterAll, afterEach, beforeAll, describe, expect, it } from "bun:test";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import {
  ATTENDANCE_PAGE,
  PRIVACY_POLICY_PAGE,
  PUBLIC_PAGES,
  SECURITY_TRUST_PAGE,
  TERMS_PAGE,
} from "./pageMeta";
import { ALL_USE_CASE_CONTENT } from "../features/use-case/content/registry";
import { clearSession } from "../services/session";
import { routes } from "./router";

// Every use-case page must render its own heading under its own address, and hoist its own
// title — a miswired route or a copy-pasted content object shows up here as the wrong page.
// The list is the registry itself, so a new page is covered the moment it joins.
const USE_CASE_ROUTES = [
  { path: ATTENDANCE_PAGE.path, title: ATTENDANCE_PAGE.title, heading: /without the register/i },
  ...ALL_USE_CASE_CONTENT.map((content) => ({
    path: content.meta.path,
    title: content.meta.title,
    heading: content.heading,
  })),
];

function setOnline(value: boolean): void {
  Object.defineProperty(navigator, "onLine", { value, configurable: true });
}

type TestRouter = ReturnType<typeof createMemoryRouter>;

function renderAt(path: string): TestRouter {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(<RouterProvider router={router} />);
  return router;
}

// The home page waits for its country-code loader. Failing the request at once
// makes the loader fall back to India, so the tests never wait on the network.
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
  setOnline(true);
  cleanup();
  clearSession();
});

describe("router", () => {
  // The finder gets 3s: the home page renders more sections now, and at the
  // default 1s these two flaked once under the full parallel suite.
  it("renders the home page at /", async () => {
    renderAt("/");

    expect(
      await screen.findByRole(
        "heading",
        { level: 1, name: /run your jobs, attendance and leave/i },
        { timeout: 3000 },
      ),
    ).toBeInTheDocument();
    // The removed clients strip must stay gone: no anchor, no invented client names.
    expect(document.getElementById("clients")).toBeNull();
    expect(document.getElementById("clients-title")).toBeNull();
    for (const name of [
      "Surya College",
      "Raj Electronics",
      "Crown International",
      "Surya International School",
      "Master Mind",
      "Pearl",
      "Aircool Airconditioners",
      "Fem Pharma",
      "Zuba Spirits",
    ]) {
      expect(screen.queryByText(name)).toBeNull();
    }
    expect(screen.queryByText("Trusted by growing businesses")).toBeNull();
    expect(screen.queryByText("Page not found")).toBeNull();
  });

  it.each(["/does-not-exist", "/a/b/c", "/index.html", "/HOME"])(
    "renders the not-found page for %s",
    (path) => {
      renderAt(path);

      expect(screen.getByRole("heading", { name: "This page is not here." })).toBeInTheDocument();
    },
  );

  it.each(USE_CASE_ROUTES)(
    "renders $path with its own heading and document title",
    ({ path, title, heading }) => {
      renderAt(path);

      expect(screen.getByRole("heading", { level: 1, name: heading })).toBeInTheDocument();
      expect(document.title).toBe(title);
    },
  );

  // The legal pages are not use-case pages, so they are listed here. A wrong or missing page
  // would otherwise pass every other check while the footer still links to it.
  it.each([
    { path: "/privacy-policy", title: PRIVACY_POLICY_PAGE.title, heading: "Privacy policy" },
    { path: "/terms", title: TERMS_PAGE.title, heading: "Terms of service" },
    { path: "/security-trust", title: SECURITY_TRUST_PAGE.title, heading: "Security and trust" },
  ])(
    "renders the legal page $path with its heading and document title",
    ({ path, title, heading }) => {
      renderAt(path);

      expect(screen.getByRole("heading", { level: 1, name: heading })).toBeInTheDocument();
      expect(document.title).toBe(title);
      // The sidebar is a named group inside main, not a nested complementary landmark.
      const main = screen.getByRole("main");
      expect(
        within(main).getByRole("group", { name: "Page navigation and help" }),
      ).toBeInTheDocument();
      expect(document.querySelectorAll("main aside")).toHaveLength(0);
      expect(screen.queryByRole("complementary")).toBeNull();
    },
  );

  it("lists every public page in the footer", () => {
    renderAt("/features");

    // The footer holds the Company, Solutions and Industry groups, plus the policy link in its
    // bottom strip. Phone and email links are not pages, so only site paths count here.
    const hrefs = within(screen.getByRole("contentinfo"))
      .getAllByRole("link")
      .map((link) => link.getAttribute("href"))
      .filter((href): href is string => href?.startsWith("/") === true);
    // Derived from the meta list, so a page added there but forgotten in the footer fails here.
    expect([...hrefs].sort()).toEqual(PUBLIC_PAGES.map((page) => page.path).sort());
  });

  // The "Fenzit also helps" links are the site's SEO cross-links; these assertions keep a
  // rotation bug or a copy-pasted label from shipping in the static HTML of all 20 pages.
  it.each(ALL_USE_CASE_CONTENT.map((content) => ({ path: content.meta.path })))(
    "renders four sibling links on $path, none pointing at the page itself",
    ({ path }) => {
      renderAt(path);

      const cta = screen.getByRole("region", { name: "See it working for your team" });
      const siblingLinks = within(within(cta).getByRole("list")).getAllByRole("link");
      expect(siblingLinks).toHaveLength(4);
      expect(new Set(siblingLinks.map((link) => link.getAttribute("href"))).size).toBe(4);
      for (const link of siblingLinks) {
        const target = ALL_USE_CASE_CONTENT.find(
          (entry) => entry.meta.path === link.getAttribute("href"),
        );
        expect(target).toBeDefined();
        expect(link).toHaveTextContent(target?.shortLabel ?? "");
      }
    },
  );

  it("makes the header's brand a link back to the home page", () => {
    renderAt("/attendance");

    const brand = screen.getByRole("link", { name: "Fenzit" });
    expect(brand).toHaveAttribute("href", "/");
  });

  it("points the header at real public routes with no hash-only section links", () => {
    renderAt("/attendance");

    // Two CSS-hidden responsive trees share the Primary label (desktop inline nav
    // and the mobile/tablet disclosure sheet); scope each query to one of them.
    const navs = screen.getAllByRole("navigation", { name: "Primary" });
    expect(navs).toHaveLength(2);
    const navHrefs = (nav: HTMLElement) =>
      within(nav)
        .getAllByRole("link")
        .map((link) => link.getAttribute("href"));
    expect(navHrefs(navs[0]!)).toEqual(["/features", "/attendance", "/pricing"]);
    expect(navHrefs(navs[1]!)).toEqual([
      "/features",
      "/attendance",
      "/pricing",
      "/app/download",
      "/book-demo",
      "/login",
    ]);
    expect(document.querySelector('a[href*="/#"]')).toBeNull();
    expect(
      screen.queryByText("The Fenzit app is live on Google Play and the App Store."),
    ).toBeNull();
  });

  it("scrolls to the top when a link moves to another page", async () => {
    renderAt("/attendance");

    const originalScrollTo = window.scrollTo;
    const calls: Array<[number, number]> = [];
    window.scrollTo = ((x: number, y: number) => {
      calls.push([x, y]);
    }) as typeof window.scrollTo;
    try {
      fireEvent.click(screen.getByRole("link", { name: "AC service" }));
      await screen.findByRole("heading", { level: 1, name: /AC service software/i });
    } finally {
      window.scrollTo = originalScrollTo;
    }

    expect(calls).toContainEqual([0, 0]);
  });

  it("restores the scroll position when navigating back", async () => {
    const router = renderAt("/attendance");

    const originalScrollTo = window.scrollTo;
    const calls: Array<[number, number]> = [];
    window.scrollTo = ((x: number, y: number) => {
      calls.push([x, y]);
    }) as typeof window.scrollTo;
    // ScrollRestoration reads window.scrollY to save the position when a page is left.
    Object.defineProperty(window, "scrollY", { value: 240, configurable: true });
    try {
      fireEvent.click(screen.getByRole("link", { name: "AC service" }));
      await screen.findByRole("heading", { level: 1, name: /AC service software/i });
      await act(async () => {
        await router.navigate(-1);
      });
      await screen.findByRole("heading", { level: 1, name: /without the register/i });
    } finally {
      window.scrollTo = originalScrollTo;
      Object.defineProperty(window, "scrollY", { value: 0, configurable: true });
    }

    // The push to the AC page opened at the top; coming back restored where /attendance was.
    expect(calls).toContainEqual([0, 0]);
    expect(calls).toContainEqual([0, 240]);
  });

  it("links from the not-found page back to the home page", async () => {
    renderAt("/missing");

    const link = screen.getByRole("link", { name: "Go home" });
    expect(link).toHaveAttribute("href", "/");

    fireEvent.click(link);

    expect(
      await screen.findByRole(
        "heading",
        { level: 1, name: /run your jobs, attendance and leave/i },
        { timeout: 3000 },
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText("Page not found")).toBeNull();
  });

  it("shows the offline banner on every route, not only the home page", () => {
    setOnline(false);
    renderAt("/missing");

    expect(screen.getByText(/you are offline/i)).toBeInTheDocument();
  });

  it("keeps the offline banner while the user navigates between routes", () => {
    setOnline(false);
    renderAt("/missing");
    expect(screen.getByText(/you are offline/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("link", { name: "Go home" }));

    expect(screen.getByText(/you are offline/i)).toBeInTheDocument();
  });
});
