import { afterEach, describe, expect, it } from "bun:test";
import { cleanup, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { ruleDeclarations } from "../../../testing/cssRules";
import { hasRawColour, readCssModule } from "../../../testing/cssSource";
import { Footer } from "./Footer";

afterEach(cleanup);

const EXPECTED_VERIFY_URL =
  "https://www.startupindia.gov.in/content/sih/en/block-chain-recognised-certificate.html?DIPP=DIPP290906";

function renderFooter() {
  render(
    <MemoryRouter>
      <Footer />
    </MemoryRouter>,
  );
  return screen.getByRole("contentinfo");
}

describe("Footer social links", () => {
  it("shows the social group with three links on every page that uses the footer", () => {
    const footer = renderFooter();
    const group = within(footer).getByRole("group", { name: "Social media" });
    const links = within(group).getAllByRole("link");

    expect(links).toHaveLength(3);
  });

  it("opens each social link in a new tab with noopener and noreferrer", () => {
    const footer = renderFooter();
    const group = within(footer).getByRole("group", { name: "Social media" });

    for (const link of within(group).getAllByRole("link")) {
      expect(link).toHaveAttribute("target", "_blank");
      const rel = link.getAttribute("rel") ?? "";
      expect(rel).toContain("noopener");
      expect(rel).toContain("noreferrer");
    }
  });

  it("does not show the old 'coming soon' LinkedIn placeholder", () => {
    const footer = renderFooter();

    expect(footer.textContent?.toLowerCase()).not.toContain("coming soon");
  });

  it("shows the Startup India chip with its exact accessible name and verify link attributes", () => {
    const footer = renderFooter();
    const chip = within(footer).getByRole("link", {
      name: "DPIIT Recognised Startup Recognition No. DIPP290906 · 2026 (opens in a new tab)",
    });

    expect(within(chip).getByText("DPIIT Recognised Startup")).toBeInTheDocument();
    expect(within(chip).getByText("Recognition No. DIPP290906 · 2026")).toBeInTheDocument();
    expect(within(chip).queryByRole("img")).toBeNull();

    const logo = chip.querySelector("img");
    expect(logo).not.toBeNull();
    expect(logo?.getAttribute("alt")).toBe("");
    expect(logo?.getAttribute("src")).toContain("dpiit-startupindia");
    expect(logo?.getAttribute("src")).not.toContain("LOCAL-TEST");
    expect(logo?.getAttribute("width")).toBe("400");
    expect(logo?.getAttribute("height")).toBe("151");

    expect(chip).toHaveAttribute("href", EXPECTED_VERIFY_URL);
    expect(chip).toHaveAttribute("target", "_blank");
    const relTokens = (chip.getAttribute("rel") ?? "").split(/\s+/).filter(Boolean);
    expect(relTokens).toContain("noopener");
    expect(relTokens).toContain("noreferrer");
  });

  it("renders the contact email as a mailto link to the shared address", () => {
    const footer = renderFooter();
    const email = within(footer).getByRole("link", { name: "hello@fenzit.com" });

    expect(email).toHaveAttribute("href", "mailto:hello@fenzit.com");
  });
});

describe("Footer contact wrapping and accessibility contract", () => {
  const css = readCssModule(import.meta.dir, "Footer.module.css");

  it("lets contact rows and links wrap instead of overflowing at 200% text and spacing", () => {
    const row = ruleDeclarations(css, ".contactRow");
    expect(row).toMatchObject({
      display: "flex",
      "flex-wrap": "wrap",
      "min-width": "0",
    });

    const bar = ruleDeclarations(css, ".contactBar");
    expect(bar).toMatchObject({
      display: "flex",
      "flex-wrap": "wrap",
      "box-sizing": "border-box",
      "min-width": "0",
      "max-width": "100%",
    });

    const links = ruleDeclarations(css, [".contactItem", ".contactEmail"]);
    expect(links).toMatchObject({
      display: "inline-flex",
      "min-width": "0",
      "max-width": "100%",
      "min-height": "var(--touch-min)",
      "font-size": "var(--font-size-base)",
      "overflow-wrap": "anywhere",
    });
    expect(links.overflow).toBeUndefined();
    expect(links["white-space"]).toBeUndefined();
    expect(links["text-overflow"]).toBeUndefined();
  });

  it("keeps the 2px focus ring and token-only styling on footer links", () => {
    const focus = ruleDeclarations(css, [
      ".companyLink:focus-visible",
      ".card:focus-visible",
      ".tag:focus-visible",
      ".contactItem:focus-visible",
      ".contactEmail:focus-visible",
    ]);
    expect(focus).toEqual({
      outline: "2px solid var(--color-border-focus)",
      "outline-offset": "2px",
    });
    expect(hasRawColour(css)).toBe(false);
  });
});
