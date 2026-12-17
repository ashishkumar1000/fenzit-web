import { afterEach, describe, expect, it } from "bun:test";
import { cleanup, render, screen } from "@testing-library/react";
import { PLAY_STORE_URL, APP_STORE_URL } from "../../../config/appStores";
import { ruleDeclarations } from "../../../testing/cssRules";
import { classTokens, hasRawColour, readCssModule } from "../../../testing/cssSource";
import { Faq } from "./Faq";
import styles from "./Faq.module.css";

afterEach(cleanup);

describe("Faq", () => {
  it("lists every question as a native disclosure", () => {
    const { container } = render(<Faq />);

    expect(screen.getByRole("heading", { name: "Questions" })).toBeInTheDocument();
    const items = container.querySelectorAll("details");
    expect(items).toHaveLength(5);
    for (const item of Array.from(items)) {
      expect(item.hasAttribute("open")).toBe(false);
      expect(item.querySelector("summary")).not.toBeNull();
    }
  });

  it("announces the new-tab cue on both store links while keeping the visible link text", () => {
    render(<Faq />);

    const play = screen.getByRole("link", { name: "Google Play (opens in a new tab)" });
    expect(play.textContent).toBe("Google Play (opens in a new tab)");
    expect(play).toHaveAttribute("href", PLAY_STORE_URL);
    expect(play).toHaveAttribute("target", "_blank");
    expect(classTokens(play)).toContain(styles.answerLink);
    const playCue = play.querySelector("span");
    expect(playCue).not.toBeNull();
    expect(classTokens(playCue as Element)).toContain(styles.srOnly);
    expect(playCue?.textContent).toBe(" (opens in a new tab)");
    expect(new Set((play.getAttribute("rel") ?? "").split(/\s+/).filter(Boolean))).toEqual(
      new Set(["noopener", "noreferrer"]),
    );

    const appStore = screen.getByRole("link", { name: "the App Store (opens in a new tab)" });
    expect(appStore.textContent).toBe("the App Store (opens in a new tab)");
    expect(appStore).toHaveAttribute("href", APP_STORE_URL);
    expect(appStore).toHaveAttribute("target", "_blank");
    expect(classTokens(appStore)).toContain(styles.answerLink);
    const appCue = appStore.querySelector("span");
    expect(appCue).not.toBeNull();
    expect(classTokens(appCue as Element)).toContain(styles.srOnly);
    expect(appCue?.textContent).toBe(" (opens in a new tab)");
    expect(new Set((appStore.getAttribute("rel") ?? "").split(/\s+/).filter(Boolean))).toEqual(
      new Set(["noopener", "noreferrer"]),
    );
  });

  it("styles the FAQ answer links with design-system link tokens, underline and focus ring", () => {
    const css = readCssModule(import.meta.dir, "Faq.module.css");

    const link = ruleDeclarations(css, ".answerLink");
    expect(link).toMatchObject({
      color: "var(--color-text-link)",
      "text-decoration": "underline",
      "text-underline-offset": "var(--space-1)",
    });

    expect(ruleDeclarations(css, ".answerLink:hover").color).toBe("var(--color-primary-hover)");

    const focus = ruleDeclarations(css, ".answerLink:focus-visible");
    expect(focus).toMatchObject({
      outline: "2px solid var(--color-border-focus)",
      "outline-offset": "2px",
    });

    const srOnly = ruleDeclarations(css, ".srOnly");
    expect(srOnly).toMatchObject({
      position: "absolute",
      width: "1px",
      height: "1px",
      overflow: "hidden",
      clip: "rect(0 0 0 0)",
      "white-space": "nowrap",
    });

    expect(hasRawColour(css)).toBe(false);
  });
});
