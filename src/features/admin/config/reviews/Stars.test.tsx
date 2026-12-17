import { afterEach, describe, expect, it } from "bun:test";
import { cleanup, render, screen } from "@testing-library/react";
import { Stars } from "./Stars";

afterEach(cleanup);

describe("Stars — accessible value over decorative glyphs", () => {
  it("names the numeric rating for screen readers and rerenders on a new value", () => {
    const { rerender } = render(<Stars value={3} />);
    expect(screen.getByRole("img", { name: "3 out of 5 stars" })).toBeTruthy();

    rerender(<Stars value={0} />);
    expect(screen.getByRole("img", { name: "0 out of 5 stars" })).toBeTruthy();

    rerender(<Stars value={5} />);
    expect(screen.getByRole("img", { name: "5 out of 5 stars" })).toBeTruthy();
  });

  it("draws five decorative glyphs that add no text or focus target", () => {
    render(<Stars value={4} />);
    const row = screen.getByRole("img", { name: "4 out of 5 stars" });
    const glyphs = row.querySelectorAll("svg");

    expect(glyphs).toHaveLength(5);
    for (const glyph of glyphs) {
      expect(glyph.getAttribute("aria-hidden")).toBe("true");
      expect(glyph.getAttribute("focusable")).toBe("false");
      expect(glyph.textContent).toBe("");
    }
    expect(row.textContent).toBe("");
  });

  it("passes the requested size through to every star", () => {
    render(<Stars value={2} size={24} />);
    const glyphs = screen.getByRole("img", { name: "2 out of 5 stars" }).querySelectorAll("svg");

    for (const glyph of glyphs) {
      expect(glyph.getAttribute("width")).toBe("24");
      expect(glyph.getAttribute("height")).toBe("24");
    }
  });
});
