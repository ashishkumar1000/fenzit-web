import { afterEach, describe, expect, it } from "bun:test";
import { cleanup, render, screen } from "@testing-library/react";
import { Audience } from "./Audience";

afterEach(cleanup);

describe("Audience", () => {
  it("renders the heading and one card each for owners and employees", () => {
    const { container } = render(<Audience />);

    expect(
      screen.getByRole("heading", { name: "You set the job. Watch it get done." }),
    ).toBeInTheDocument();
    const cards = [...container.querySelectorAll("article h3")].map((h) => h.textContent);
    expect(cards).toEqual(["For owners", "For employees"]);
  });

  it("keeps every illustration out of the accessibility tree", () => {
    const { container } = render(<Audience />);

    const art = container.querySelectorAll('svg[viewBox]:not([role="img"])');
    expect(art.length).toBeGreaterThan(0);
    for (const svg of art) expect(svg.getAttribute("aria-hidden")).toBe("true");
  });

  it("gives every bullet exactly one icon with the text as the label", () => {
    const { container } = render(<Audience />);

    const items = container.querySelectorAll("article li");
    expect(items).toHaveLength(6);
    for (const item of items) {
      expect(item.querySelectorAll("svg")).toHaveLength(1);
      expect(item.textContent?.length ?? 0).toBeGreaterThan(0);
    }
    expect(
      screen.getByText("Create jobs and assign the right skill and team."),
    ).toBeInTheDocument();
    expect(screen.getByText("Check in and out, and see your own month.")).toBeInTheDocument();
  });
});
