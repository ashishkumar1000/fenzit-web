import { afterEach, describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { cleanup, render, screen, within } from "@testing-library/react";
import { DPIIT_RECOGNITION } from "../../config/recognition";
import { ruleDeclarations } from "../../testing/cssRules";
import { stripCssComments } from "../../testing/cssSource";
import { DpiitBadge } from "./DpiitBadge";

afterEach(cleanup);

function verifyUrl(): string {
  const url = DPIIT_RECOGNITION.verifyUrl;
  if (url === null) throw new Error("verifyUrl must stay set to the certificate verify link");
  return url;
}

function styleSource(): string {
  return readFileSync(join(import.meta.dir, "DpiitBadge.module.css"), "utf8");
}

describe("DpiitBadge", () => {
  it("shows the official Startup India lockup and full recognition text in the card", () => {
    render(<DpiitBadge variant="card" />);

    const card = screen.getByRole("article", { name: "DPIIT Recognised Startup" });
    expect(within(card).getByText("DPIIT Recognised Startup")).toBeInTheDocument();
    expect(within(card).getByText("Recognition No. DIPP290906 · 2026")).toBeInTheDocument();
    expect(
      within(card).getByText(
        "Recognised as a startup by the Department for Promotion of Industry and Internal Trade (DPIIT), Government of India.",
      ),
    ).toBeInTheDocument();

    const logo = within(card).getByRole("img", { name: "DPIIT Startup India" });
    expect(logo.getAttribute("src")).toContain("dpiit-startupindia");
    expect(logo.getAttribute("src")).not.toContain("LOCAL-TEST");
    expect(logo).toHaveAttribute("width", "400");
    expect(logo).toHaveAttribute("height", "151");

    const verify = within(card).getByRole("link", {
      name: "Verify on Startup India (opens in a new tab)",
    });
    expect(verify).toHaveAttribute("href", verifyUrl());
    expect(verify).toHaveAttribute("target", "_blank");
    const rel = verify.getAttribute("rel") ?? "";
    expect(rel).toContain("noopener");
    expect(rel).toContain("noreferrer");
  });

  it("shows the Startup India lockup as decorative beside the chip text so the link name is not duplicated", () => {
    render(<DpiitBadge variant="chip" />);

    const chip = screen.getByRole("link", {
      name: "DPIIT Recognised Startup Recognition No. DIPP290906 · 2026 (opens in a new tab)",
    });
    expect(within(chip).getByText("DPIIT Recognised Startup")).toBeInTheDocument();
    expect(within(chip).getByText("Recognition No. DIPP290906 · 2026")).toBeInTheDocument();
    expect(within(chip).queryByRole("img")).toBeNull();

    const logo = chip.querySelector("img");
    expect(logo).not.toBeNull();
    expect(logo?.getAttribute("src")).toContain("dpiit-startupindia");
    expect(logo?.getAttribute("src")).not.toContain("LOCAL-TEST");
    expect(logo?.getAttribute("alt")).toBe("");
    expect(logo?.getAttribute("width")).toBe("400");
    expect(logo?.getAttribute("height")).toBe("151");

    expect(chip).toHaveAttribute("href", verifyUrl());
    expect(chip).toHaveAttribute("target", "_blank");
    const rel = chip.getAttribute("rel") ?? "";
    expect(rel).toContain("noopener");
    expect(rel).toContain("noreferrer");
  });

  it("draws the passing 2px focus ring on the chip link and the card verify link", () => {
    const css = styleSource();
    const focus = ruleDeclarations(css, [".link:focus-visible", ".verify:focus-visible"]);

    expect(focus.outline).toBe("2px solid var(--color-border-focus)");
    expect(focus["outline-offset"]).toBe("2px");
    expect(stripCssComments(css)).not.toContain("--color-ring-focus");

    expect(ruleDeclarations(css, ".verify")["min-height"]).toBe("var(--touch-min)");
    expect(ruleDeclarations(css, ".link")["min-height"]).toBe("var(--touch-min)");
  });

  it("keeps balanced wrapping for the certificate detail and pins the compact chip + fallback lockup sizing", () => {
    const css = styleSource();

    // Matched to the top-level .detail rule, not the card's `.card .detail` override.
    expect(ruleDeclarations(css, ".detail")["text-wrap"]).toBe("balance");

    // Explicit height keeps the lockup box at the 400:151 ratio when the image fails to load.
    const lockup = ruleDeclarations(css, [".chipLogo", ".cardLogo"]);
    expect(lockup.width).toBe("var(--lockup-w)");
    expect(lockup.height).toMatch(/^calc\(\s*var\(--lockup-w\)\s*\*\s*151\s*\/\s*400\s*\)$/);

    const chipLogo = ruleDeclarations(css, ".chipLogo");
    expect(chipLogo["--lockup-w"]).toBe("64px");
    expect(chipLogo["flex-shrink"]).toBe("0");

    const cardLogo = ruleDeclarations(css, ".cardLogo");
    expect(cardLogo["--lockup-w"]).toBe("132px");

    // Narrow footer columns must stay compact so the detail line does not wrap.
    const narrowMedia = "@media (max-width: 339px), (min-width: 1024px) and (max-width: 1080px)";
    const constrainedChip = ruleDeclarations(css, ".chip", { media: narrowMedia });
    expect(constrainedChip.gap).toBe("var(--space-2)");
    expect(constrainedChip["padding-inline"]).toBe("var(--space-2)");
    expect(ruleDeclarations(css, ".chipLogo", { media: narrowMedia })["--lockup-w"]).toBe("52px");

    // Tablet and up give the trust card a larger lockup.
    expect(
      ruleDeclarations(css, ".cardLogo", { media: "@media (min-width: 768px)" })["--lockup-w"],
    ).toBe("156px");
  });
});
