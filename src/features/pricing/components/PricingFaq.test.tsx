import { afterEach, describe, expect, it } from "bun:test";
import { cleanup, render, screen } from "@testing-library/react";
import { PRICING_FAQ } from "../pricingCopy";
import { PricingFaq } from "./PricingFaq";

afterEach(cleanup);

describe("PricingFaq", () => {
  it("lists every question, shares one accordion name and opens only the first answer", () => {
    const { container } = render(<PricingFaq />);

    expect(screen.getByRole("heading", { name: "Frequently asked questions" })).toBeInTheDocument();
    const items = container.querySelectorAll("details");
    expect(items).toHaveLength(PRICING_FAQ.length);
    for (const item of Array.from(items)) {
      expect(item.getAttribute("name")).toBe("faq");
    }
    expect(items[0]?.hasAttribute("open")).toBe(true);
    for (const item of Array.from(items).slice(1)) {
      expect(item.hasAttribute("open")).toBe(false);
    }
    expect(container.querySelectorAll("button")).toHaveLength(0);
    expect(container.querySelectorAll("summary")).toHaveLength(PRICING_FAQ.length);
    for (const entry of PRICING_FAQ) {
      expect(screen.getByText(entry.question)).toBeInTheDocument();
      expect(screen.getByText(entry.answer)).toBeInTheDocument();
    }
  });
});
