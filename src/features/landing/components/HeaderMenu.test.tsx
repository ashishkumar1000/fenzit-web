import { afterEach, describe, expect, it } from "bun:test";
import { cleanup, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { CONSOLE_URL } from "../../../config/console";
import { SALES_PHONE_HREF, WHATSAPP_URL } from "../../../config/contact";
import { hasMedia, ruleDeclarations } from "../../../testing/cssRules";
import { classTokens, hasRawColour, readCssModule } from "../../../testing/cssSource";
import { HeaderMenu } from "./HeaderMenu";
import styles from "./HeaderMenu.module.css";

afterEach(cleanup);

function renderMenu(path = "/pricing", signedIn = false) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <HeaderMenu signedIn={signedIn} sheetRef={() => {}} onClick={() => {}} />
    </MemoryRouter>,
  );
}

function relTokens(link: HTMLElement): string[] {
  return (link.getAttribute("rel") ?? "").split(/\s+/).filter(Boolean).sort();
}

describe("HeaderMenu", () => {
  it("renders one Primary nav in the approved order with real routes and no hash jumps", () => {
    renderMenu();

    const nav = screen.getByRole("navigation", { name: "Primary" });
    const links = within(nav).getAllByRole("link");
    expect(links.map((link) => link.textContent)).toEqual([
      "Features",
      "Attendance",
      "Pricing",
      "Download the app",
      "Book a demo",
      "Log in",
    ]);
    expect(links.map((link) => link.getAttribute("href"))).toEqual([
      "/features",
      "/attendance",
      "/pricing",
      "/app/download",
      "/book-demo",
      "/login",
    ]);
    for (const link of links) {
      expect(link.getAttribute("href")).not.toContain("/#");
    }
    expect(
      screen.queryByText("The Fenzit app is live on Google Play and the App Store."),
    ).toBeNull();
  });

  it("marks only the exact primary section route as the current page", () => {
    renderMenu("/pricing");

    const nav = screen.getByRole("navigation", { name: "Primary" });
    const current = within(nav)
      .getAllByRole("link")
      .filter((link) => link.getAttribute("aria-current") === "page");
    expect(current.map((link) => link.textContent)).toEqual(["Pricing"]);
  });

  it.each(["/features", "/attendance", "/pricing"])(
    "marks the exact primary route %s as current",
    (path) => {
      renderMenu(path);
      const nav = screen.getByRole("navigation", { name: "Primary" });
      const current = within(nav)
        .getAllByRole("link")
        .filter((link) => link.getAttribute("aria-current") === "page");
      expect(current).toHaveLength(1);
    },
  );

  it.each(["/app/download", "/book-demo", "/login", "/features/extra"])(
    "keeps utility and non-exact routes %s plain without active styling",
    (path) => {
      renderMenu(path);
      expect(document.querySelectorAll('[aria-current="page"]')).toHaveLength(0);
    },
  );

  it("keeps the sheet's Start free button pointed at the download route", () => {
    renderMenu();

    const startFree = screen.getByRole("link", { name: "Start free" });
    expect(startFree).toHaveAttribute("href", "/app/download");
    expect(classTokens(startFree)).toContain(styles.sheetCta);

    const region = screen.getByRole("region", { name: "Get started" });
    expect(classTokens(region)).not.toContain(styles.sheet);
    expect(within(region).getByRole("link", { name: "Start free" })).toBe(startFree);
    expect(
      within(region).getByRole("link", { name: "WhatsApp (opens in a new tab)" }),
    ).toBeInTheDocument();
    expect(within(region).getByRole("link", { name: "Call" })).toBeInTheDocument();
  });

  it("renders WhatsApp and Call with the approved contact targets and cues", () => {
    renderMenu();

    const whatsapp = screen.getByRole("link", { name: "WhatsApp (opens in a new tab)" });
    expect(whatsapp).toHaveAttribute("href", WHATSAPP_URL);
    expect(whatsapp).toHaveAttribute("href", "https://wa.me/919279230451");
    expect(whatsapp).toHaveAttribute("target", "_blank");
    expect(relTokens(whatsapp)).toEqual(["noopener", "noreferrer"]);
    expect(whatsapp.textContent).toBe("WhatsApp (opens in a new tab)");
    const cue = whatsapp.querySelector("span");
    expect(cue?.textContent).toBe(" (opens in a new tab)");
    expect(classTokens(cue as Element)).toContain(styles.srOnly);
    const whatsappIcon = whatsapp.querySelector("svg");
    expect(whatsappIcon?.getAttribute("aria-hidden")).toBe("true");
    expect(classTokens(whatsappIcon as Element)).toContain(styles.whatsappIcon);

    const call = screen.getByRole("link", { name: "Call" });
    expect(call).toHaveAttribute("href", SALES_PHONE_HREF);
    expect(call).toHaveAttribute("href", "tel:+919279230451");
    expect(call).not.toHaveAttribute("target");
    const callIcon = call.querySelector("svg");
    expect(callIcon?.getAttribute("aria-hidden")).toBe("true");
  });

  it("renders Console as a new-tab external anchor with a cue when signed in", () => {
    renderMenu("/pricing", true);

    expect(screen.queryByRole("link", { name: "Log in" })).toBeNull();
    const consoleLink = screen.getByRole("link", { name: "Console (opens in a new tab)" });
    expect(consoleLink).toHaveAttribute("href", CONSOLE_URL);
    expect(consoleLink).toHaveAttribute("target", "_blank");
    expect(relTokens(consoleLink)).toEqual(["noopener", "noreferrer"]);
    expect(consoleLink.textContent).toBe("Console (opens in a new tab)");
    const cue = consoleLink.querySelector("span");
    expect(cue?.textContent).toBe(" (opens in a new tab)");
    expect(classTokens(cue as Element)).toContain(styles.srOnly);
  });

  it("keeps static popover attributes on the sheet root for pre-render/hydration", () => {
    renderMenu();

    const sheet = document.getElementById("primary-menu");
    expect(sheet).not.toBeNull();
    expect(sheet).toHaveAttribute("popover", "auto");
    expect(classTokens(sheet as Element)).toContain(styles.sheet);
  });

  it("styles the sheet as a full-width hidden-by-default anchored disclosure", () => {
    const css = readCssModule(import.meta.dir, "HeaderMenu.module.css");
    const sheet = ruleDeclarations(css, ".sheet");
    expect(sheet).toMatchObject({
      position: "fixed",
      display: "none",
      "z-index": "15",
      "--sheet-top": "var(--header-h, calc(var(--layout-app-bar-h) + env(safe-area-inset-top)))",
      inset: "var(--sheet-top) 0 auto 0",
      width: "100%",
      "max-width": "none",
      height: "calc(100dvh - var(--sheet-top))",
      "max-height": "calc(100dvh - var(--sheet-top))",
      "border-bottom": "1px solid var(--color-border-subtle)",
      "border-radius": "0",
      background: "var(--color-surface-card)",
      "box-shadow": "none",
      "overflow-y": "auto",
      "overscroll-behavior": "contain",
      "position-anchor": "--site-header",
    });
    expect(ruleDeclarations(css, '.sheet[data-open="true"]').display).toBe("block");
    expect(ruleDeclarations(css, ".sheet::backdrop")).toMatchObject({
      background: "transparent",
      "pointer-events": "none",
    });
    expect(
      ruleDeclarations(css, ".sheet:popover-open", {
        media: "@supports selector(:popover-open)",
      }).display,
    ).toBe("block");
    expect(
      ruleDeclarations(css, '.sheet:not(:popover-open):not([data-open="true"])', {
        media: "@supports selector(:popover-open)",
      }).display,
    ).toBe("none");
    expect(
      ruleDeclarations(css, [".sheet", '.sheet[data-open="true"]'], {
        media: "@media (min-width: 1024px)",
      }).display,
    ).toBe("none");
    expect(
      ruleDeclarations(css, ".sheet:popover-open", {
        media: "@supports selector(:popover-open) @media (min-width: 1024px)",
      }).display,
    ).toBe("none");
  });

  it("styles the sheet rows, active state, divider and contact grid from tokens", () => {
    const css = readCssModule(import.meta.dir, "HeaderMenu.module.css");

    const link = ruleDeclarations(css, ".sheetLink");
    expect(link["min-height"]).toBe("var(--touch-comfort)");
    expect(link["font-size"]).toBe("var(--font-size-base)");
    expect(link.color).toBe("var(--color-text-body)");

    const active = ruleDeclarations(css, '.sheetLink[aria-current="page"]');
    expect(active).toMatchObject({
      background: "var(--color-primary-soft)",
      color: "var(--color-text-link)",
      "font-weight": "var(--font-weight-semibold)",
    });

    const focus = ruleDeclarations(css, ".sheetLink:focus-visible");
    expect(focus.outline).toBe("2px solid var(--color-border-focus)");
    expect(focus["outline-offset"]).toBe("2px");

    const divider = ruleDeclarations(css, ".divider");
    expect(divider["border-top"]).toBe("1px solid var(--color-border-subtle)");
    expect(divider.margin).toBe("var(--space-4) 0");

    const grid = ruleDeclarations(css, ".contactRow");
    expect(grid["grid-template-columns"]).toBe("repeat(auto-fit, minmax(min(100%, 9.5rem), 1fr))");
    expect(grid.gap).toBe("var(--space-2)");

    const contact = ruleDeclarations(css, ".sheet .contactCta");
    expect(contact).toMatchObject({
      width: "100%",
      "min-width": "0",
      "min-height": "var(--touch-min)",
      padding: "var(--space-1) var(--space-3)",
      "font-size": "var(--font-size-sm)",
      "white-space": "normal",
    });
    expect(contact["box-shadow"]).toBeUndefined();

    const sheetCta = ruleDeclarations(css, ".sheet .sheetCta");
    expect(sheetCta).toMatchObject({
      width: "100%",
      padding: "var(--space-1) var(--space-5)",
      "white-space": "normal",
      "box-shadow": "none",
    });

    expect(hasRawColour(css)).toBe(false);
    expect(css).not.toContain("--color-ring-focus");
  });

  it("gates motion behind reduced-motion preference and keeps forced-colors outlines", () => {
    const css = readCssModule(import.meta.dir, "HeaderMenu.module.css");

    expect(hasMedia(css, "@media (prefers-reduced-motion: no-preference)")).toBe(true);
    expect(hasMedia(css, "@media (forced-colors: active)")).toBe(true);
    expect(css).toContain("@keyframes sheetIn");
    expect(css).toContain("@starting-style");
    expect(
      ruleDeclarations(css, '.sheetLink[aria-current="page"]', {
        media: "@media (forced-colors: active)",
      }).outline,
    ).toBe("2px solid Highlight");
  });

  it("gives the sheet primary CTA a visible system button boundary in forced colors", () => {
    const css = readCssModule(import.meta.dir, "HeaderMenu.module.css");
    const media = "@media (forced-colors: active)";

    expect(ruleDeclarations(css, ".sheet .sheetCta", { media })).toMatchObject({
      border: "1px solid ButtonText",
      background: "ButtonFace",
      color: "ButtonText",
      "text-decoration": "none",
      transition: "none",
    });
    expect(
      ruleDeclarations(css, [".sheet .sheetCta:hover", ".sheet .sheetCta:active"], { media }),
    ).toMatchObject({
      "border-color": "Highlight",
      background: "Highlight",
      color: "HighlightText",
    });
    expect(ruleDeclarations(css, ".sheet .sheetCta:focus-visible", { media })).toMatchObject({
      outline: "2px solid Highlight",
      "outline-offset": "2px",
    });
  });
});
