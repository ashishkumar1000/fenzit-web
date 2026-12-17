import { afterEach, describe, expect, it } from "bun:test";
import { act, cleanup, render, screen, within } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { clearSession, SESSION_KEY, writeSession } from "../../../services/session";
import { hasMedia, ruleDeclarations } from "../../../testing/cssRules";
import { classTokens, hasRawColour, readCssModule } from "../../../testing/cssSource";
import { Header } from "./Header";
import headerStyles from "./Header.module.css";
import menuStyles from "./HeaderMenu.module.css";

afterEach(() => {
  cleanup();
  clearSession();
});

function renderHeader(path = "/") {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Header />
    </MemoryRouter>,
  );
}

function links(role: string) {
  return screen.queryAllByRole("link", { name: role });
}

describe("Header", () => {
  it("keeps the pre-rendered popover markup static for hydration", () => {
    const html = renderToString(
      <MemoryRouter>
        <Header />
      </MemoryRouter>,
    );

    expect(html).toContain('popover="auto"');
    expect(html.toLowerCase()).toContain('popovertarget="primary-menu"');
    expect(html).toContain('aria-controls="primary-menu"');
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain('id="primary-menu"');
  });

  it("points every header and sheet action at real public routes with no promo strip or hash links", () => {
    renderHeader("/attendance");

    for (const link of links("Start free")) {
      expect(link).toHaveAttribute("href", "/app/download");
    }
    const startFree = links("Start free");
    expect(startFree).toHaveLength(3);
    const startFreeTokens = startFree.map((link) => classTokens(link));
    expect(startFreeTokens.some((tokens) => tokens.includes(headerStyles.compactCta))).toBe(true);
    expect(startFreeTokens.some((tokens) => tokens.includes(headerStyles.desktopCta))).toBe(true);
    expect(startFreeTokens.some((tokens) => tokens.includes(menuStyles.sheetCta))).toBe(true);
    expect(links("Book a demo").map((link) => link.getAttribute("href"))).toEqual([
      "/book-demo",
      "/book-demo",
    ]);
    expect(document.querySelectorAll('a[href*="/#"]')).toHaveLength(0);
    expect(
      screen.queryByText("The Fenzit app is live on Google Play and the App Store."),
    ).toBeNull();
    expect(screen.queryByText("Get the app")).toBeNull();
  });

  it("marks only the exact desktop primary route as the current page", () => {
    renderHeader("/pricing");
    const desktopNav = screen.getAllByRole("navigation", { name: "Primary" })[0]!;
    const current = within(desktopNav)
      .getAllByRole("link")
      .filter((link) => link.getAttribute("aria-current") === "page");
    expect(current.map((link) => link.textContent)).toEqual(["Pricing"]);

    cleanup();
    renderHeader("/features/extra");
    const extraNav = screen.getAllByRole("navigation", { name: "Primary" })[0]!;
    expect(
      within(extraNav)
        .getAllByRole("link")
        .some((link) => link.hasAttribute("aria-current")),
    ).toBe(false);
  });

  it("makes the brand a home link and keeps the DPIIT lockup outside it", () => {
    renderHeader();

    const brand = screen.getByRole("link", { name: "Fenzit" });
    expect(brand).toHaveAttribute("href", "/");

    const logo = screen.getByRole("img", { name: "DPIIT Startup India" });
    expect(logo.getAttribute("src")).toContain("dpiit-startupindia");
    expect(logo.getAttribute("src")).not.toContain("LOCAL-TEST");
    expect(logo).toHaveAttribute("width", "400");
    expect(logo).toHaveAttribute("height", "151");
    expect(logo).not.toHaveAttribute("loading");
    expect(brand.contains(logo)).toBe(false);
  });

  it("exposes the menu button whose label and expanded state track the panel", () => {
    renderHeader();

    const button = screen.getByRole("button", { name: "Menu" });
    expect(button).toHaveAttribute("aria-controls", "primary-menu");
    expect(button).toHaveAttribute("aria-expanded", "false");
    expect(button).not.toHaveAttribute("popovertarget");
    expect(document.documentElement.dataset.popoverMode).toBe("fallback");
    const sheet = document.getElementById("primary-menu");
    expect(sheet).not.toHaveAttribute("popover");
  });

  it("shows a Log in link to /login when no session is saved", () => {
    renderHeader();

    const logins = links("Log in");
    expect(logins).toHaveLength(2);
    for (const link of logins) {
      expect(link).toHaveAttribute("href", "/login");
    }
    expect(links("Console (opens in a new tab)")).toHaveLength(0);
  });

  it("renders external Console anchors with the new-tab cue in desktop and sheet when signed in", () => {
    writeSession({ token: "test-token", name: "Mona" });
    renderHeader();

    const consoles = links("Console (opens in a new tab)");
    expect(consoles).toHaveLength(2);
    for (const consoleLink of consoles) {
      expect(consoleLink).toHaveAttribute("href", "https://console.fenzit.com");
      expect(consoleLink).toHaveAttribute("target", "_blank");
      expect((consoleLink.getAttribute("rel") ?? "").split(/\s+/).filter(Boolean).sort()).toEqual([
        "noopener",
        "noreferrer",
      ]);
      expect(consoleLink.textContent).toBe("Console (opens in a new tab)");
    }
    expect(links("Log in")).toHaveLength(0);
  });

  it("keeps signed-in state when the saved session has no display name", () => {
    writeSession({ token: "test-token", name: null });
    renderHeader();

    expect(links("Console (opens in a new tab)")).toHaveLength(2);
    expect(links("Log in")).toHaveLength(0);
  });

  it("switches both Console anchors back to Log in when another tab clears the session", () => {
    writeSession({ token: "test-token", name: "Mona" });
    renderHeader();
    expect(links("Console (opens in a new tab)")).toHaveLength(2);

    clearSession();
    act(() => {
      window.dispatchEvent(new StorageEvent("storage", { key: SESSION_KEY }));
    });

    expect(links("Log in")).toHaveLength(2);
    expect(links("Console (opens in a new tab)")).toHaveLength(0);
  });

  it("styles both header modules from tokens without raw colours or the pale ring token", () => {
    const headerCss = readCssModule(import.meta.dir, "Header.module.css");
    const menuCss = readCssModule(import.meta.dir, "HeaderMenu.module.css");

    expect(headerCss).not.toContain("--color-ring-focus");
    expect(menuCss).not.toContain("--color-ring-focus");
    expect(hasRawColour(headerCss)).toBe(false);
    expect(hasRawColour(menuCss)).toBe(false);
  });

  it("keeps the DPIIT lockup at the 400:151 ratio across every width tier", () => {
    const css = readCssModule(import.meta.dir, "Header.module.css");
    const base = ruleDeclarations(css, ".recognition");
    expect(base["--lockup-w"]).toBe("60px");
    expect(base.width).toBe("var(--lockup-w)");
    expect(base.height).toMatch(/^calc\(\s*var\(--lockup-w\)\s*\*\s*151\s*\/\s*400\s*\)$/);

    const narrow = ruleDeclarations(css, ".recognition", {
      media: "@media (max-width: 389px)",
    });
    expect(narrow["--lockup-w"]).toBe("48px");
    const narrowest = ruleDeclarations(css, ".recognition", {
      media: "@media (max-width: 359px)",
    });
    expect(narrowest["--lockup-w"]).toBe("44px");
    const tablet = ruleDeclarations(css, ".recognition", {
      media: "@media (min-width: 768px)",
    });
    expect(tablet["--lockup-w"]).toBe("64px");
    const desktop = ruleDeclarations(css, ".recognition", {
      media: "@media (min-width: 1024px)",
    });
    expect(desktop["--lockup-w"]).toBe("84px");
  });

  it("styles the sticky flat header and wrap-safe row from tokens only", () => {
    const css = readCssModule(import.meta.dir, "Header.module.css");

    const header = ruleDeclarations(css, ".header");
    expect(header).toMatchObject({
      position: "sticky",
      top: "0",
      "z-index": "10",
      "padding-top": "env(safe-area-inset-top)",
      background: "var(--color-surface-card)",
      "border-bottom": "1px solid var(--color-border-subtle)",
      "anchor-name": "--site-header",
    });
    expect(header["box-shadow"]).toBeUndefined();

    const row = ruleDeclarations(css, ".row");
    expect(row).toMatchObject({
      display: "flex",
      "flex-wrap": "wrap",
      "min-height": "calc(var(--layout-app-bar-h) - 1px)",
      "padding-block": "calc(var(--space-1) / 2)",
    });
    expect(row.height).toBeUndefined();

    const compact = ruleDeclarations(css, ".header .compactCta");
    expect(compact).toMatchObject({
      "min-height": "var(--touch-min)",
      "font-size": "var(--font-size-sm)",
      "box-shadow": "none",
    });
    const desktopCta = ruleDeclarations(css, ".header .desktopCta");
    expect(desktopCta).toMatchObject({
      padding: "var(--space-1) var(--space-5)",
      "white-space": "normal",
      "box-shadow": "none",
    });
    const menuButton = ruleDeclarations(css, ".menuButton");
    expect(menuButton).toMatchObject({
      width: "var(--touch-min)",
      height: "var(--touch-min)",
      "min-width": "var(--touch-min)",
      "min-height": "var(--touch-min)",
    });
  });

  it("gives both primary header CTAs a visible system button boundary in forced colors", () => {
    const css = readCssModule(import.meta.dir, "Header.module.css");
    const media = "@media (forced-colors: active)";

    expect(hasMedia(css, media)).toBe(true);
    expect(
      ruleDeclarations(css, [".header .compactCta", ".header .desktopCta"], { media }),
    ).toMatchObject({
      border: "1px solid ButtonText",
      background: "ButtonFace",
      color: "ButtonText",
      "text-decoration": "none",
      transition: "none",
    });
    expect(
      ruleDeclarations(
        css,
        [
          ".header .compactCta:hover",
          ".header .desktopCta:hover",
          ".header .compactCta:active",
          ".header .desktopCta:active",
        ],
        { media },
      ),
    ).toMatchObject({
      "border-color": "Highlight",
      background: "Highlight",
      color: "HighlightText",
    });
    expect(
      ruleDeclarations(
        css,
        [".header .compactCta:focus-visible", ".header .desktopCta:focus-visible"],
        { media },
      ),
    ).toMatchObject({
      outline: "2px solid Highlight",
      "outline-offset": "2px",
    });
  });
});
