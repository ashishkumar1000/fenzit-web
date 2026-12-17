import { afterEach, describe, expect, it } from "bun:test";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { PLAY_STORE_URL, APP_STORE_URL } from "../../../config/appStores";
import { ruleDeclarations } from "../../../testing/cssRules";
import { classTokens, readCssModule } from "../../../testing/cssSource";
import { GetApp } from "./GetApp";
import styles from "./GetApp.module.css";

afterEach(cleanup);

function renderPanel() {
  return render(
    <MemoryRouter>
      <GetApp />
    </MemoryRouter>,
  );
}

describe("GetApp", () => {
  it("renders both store badges, the demo fallback and the scan tiles", () => {
    renderPanel();

    expect(
      screen.getByRole("link", { name: "Get Fenzit on Google Play (opens the Play Store)" }),
    ).toHaveAttribute("href", PLAY_STORE_URL);
    expect(
      screen.getByRole("link", { name: "Download Fenzit on the App Store (opens the App Store)" }),
    ).toHaveAttribute("href", APP_STORE_URL);
    const demo = screen.getByRole("link", { name: "Prefer a walkthrough? Book a demo" });
    expect(demo).toHaveAttribute("href", "/book-demo");
    expect(classTokens(demo)).toContain(styles.demoCta);
    expect(
      screen.getByAltText("QR code that opens the Fenzit app download page"),
    ).toBeInTheDocument();
    expect(screen.getByText("Scan to install on your phone.")).toBeInTheDocument();
  });

  it("lets the secondary CTA wrap inside the panel on narrow viewports", () => {
    const css = readCssModule(import.meta.dir, "GetApp.module.css");

    expect(ruleDeclarations(css, ".body")).toMatchObject({
      "grid-template-columns": "minmax(0, 1fr)",
      "min-width": "0",
    });

    expect(ruleDeclarations(css, ".side")).toMatchObject({
      "grid-template-columns": "minmax(0, 1fr)",
      "min-width": "0",
    });

    expect(ruleDeclarations(css, ".actions")["min-width"]).toBe("0");

    const cta = ruleDeclarations(css, ".actions .demoCta");
    expect(cta).toMatchObject({
      "max-width": "100%",
      "min-width": "0",
      "white-space": "normal",
      "overflow-wrap": "anywhere",
    });
  });

  it("restores the wider demo CTA padding from 768px up", () => {
    const css = readCssModule(import.meta.dir, "GetApp.module.css");
    const cta = ruleDeclarations(css, ".actions .demoCta", {
      media: "@media (min-width: 768px)",
    });
    expect(cta["padding-inline"]).toBe("var(--space-5)");
  });

  it("keeps every perk to a fact true today", () => {
    renderPanel();

    for (const perk of screen.getAllByRole("listitem")) {
      expect(
        /180 days free|owners and employees|phone-number sign-in/i.test(perk.textContent!),
      ).toBe(true);
    }
  });
});
