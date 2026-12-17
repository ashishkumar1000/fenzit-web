import { afterEach, describe, expect, it } from "bun:test";
import { cleanup, render, screen } from "@testing-library/react";
import { BannerArt, EmptyLockedGlyph, ReplyGlyph, StarGlyph, TabMobileGlyph } from "./configGlyphs";

afterEach(cleanup);

function decorativeSvg(container: HTMLElement): SVGElement | null {
  const svg = container.querySelector("svg");
  expect(svg?.getAttribute("aria-hidden")).toBe("true");
  expect(svg?.getAttribute("focusable")).toBe("false");
  expect(svg?.getAttribute("aria-label")).toBeNull();
  expect(svg?.querySelector("title")).toBeNull();
  expect(svg?.textContent).toBe("");
  expect(screen.queryByRole("img")).toBeNull();
  return svg;
}

describe("configGlyphs — decorative contract", () => {
  it("renders a tab glyph at its default square size with no accessible role or name", () => {
    const { container } = render(<TabMobileGlyph />);

    const svg = decorativeSvg(container);

    expect(svg?.getAttribute("width")).toBe("24");
    expect(svg?.getAttribute("height")).toBe("24");
  });

  it("honours a custom size while keeping the canvas square", () => {
    const { container } = render(<TabMobileGlyph size={40} />);

    const svg = decorativeSvg(container);

    expect(svg?.getAttribute("width")).toBe("40");
    expect(svg?.getAttribute("height")).toBe("40");
  });

  it("keeps the 5:4 empty-state art ratio at the default and a custom size", () => {
    const first = render(<EmptyLockedGlyph />);
    const defaultSvg = decorativeSvg(first.container);
    expect(defaultSvg?.getAttribute("width")).toBe("120");
    expect(defaultSvg?.getAttribute("height")).toBe("96");
    first.unmount();

    const second = render(<EmptyLockedGlyph size={96} />);
    const customSvg = decorativeSvg(second.container);
    expect(customSvg?.getAttribute("width")).toBe("96");
    expect(customSvg?.getAttribute("height")).toBe("76.8");
  });

  it("keeps the compact glyph default sizes for stars and replies", () => {
    const star = render(<StarGlyph />);
    const starSvg = decorativeSvg(star.container);
    expect(starSvg?.getAttribute("width")).toBe("16");
    expect(starSvg?.getAttribute("height")).toBe("16");
    star.unmount();

    const reply = render(<ReplyGlyph />);
    const replySvg = decorativeSvg(reply.container);
    expect(replySvg?.getAttribute("width")).toBe("20");
    expect(replySvg?.getAttribute("height")).toBe("20");
  });

  it("keeps the wide page banner decorative and out of the accessibility tree", () => {
    const { container } = render(<BannerArt />);

    decorativeSvg(container);
  });
});
