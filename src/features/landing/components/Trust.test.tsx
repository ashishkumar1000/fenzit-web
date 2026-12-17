import { afterEach, describe, expect, it } from "bun:test";
import { cleanup, render, screen, within } from "@testing-library/react";
import { Trust } from "./Trust";

afterEach(cleanup);

const EXPECTED_VERIFY_URL =
  "https://www.startupindia.gov.in/content/sih/en/block-chain-recognised-certificate.html?DIPP=DIPP290906";

describe("Trust", () => {
  it("renders the three separation points with decorative icons", () => {
    render(<Trust />);

    const section = screen.getByRole("region", { name: "Your business, kept separate" });
    expect(within(section).getAllByRole("listitem")).toHaveLength(3);
    expect(
      screen.getByText("Sign in with your phone number and a one-time code."),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Each company sees only its own jobs, attendance, people and reports."),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Location is taken only at job steps and attendance check-ins that need it.",
      ),
    ).toBeInTheDocument();

    const icons = section.querySelectorAll("svg");
    expect(icons.length).toBeGreaterThanOrEqual(3);
    for (const icon of icons) {
      expect(icon.getAttribute("aria-hidden")).toBe("true");
      expect(icon.getAttribute("focusable")).toBe("false");
    }
  });

  it("renders the DPIIT recognition card with its exact verify link attributes", () => {
    render(<Trust />);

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
    expect(verify).toHaveAttribute("href", EXPECTED_VERIFY_URL);
    expect(verify).toHaveAttribute("target", "_blank");
    const relTokens = (verify.getAttribute("rel") ?? "").split(/\s+/).filter(Boolean);
    expect(relTokens).toContain("noopener");
    expect(relTokens).toContain("noreferrer");
  });
});
