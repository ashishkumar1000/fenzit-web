import { afterEach, describe, expect, it } from "bun:test";
import { cleanup, render } from "@testing-library/react";
import { SectionUnavailableArt } from "./SectionUnavailableArt";

// The shared "section could not load" scene. It carries no information, so
// these tests pin the two things that must not drift: it is hidden from
// assistive technology, and it stays one quiet drawing — no lettering, no
// sketch filter.

afterEach(cleanup);

describe("SectionUnavailableArt", () => {
  it("is decorative and keyboard-inert", () => {
    const { container } = render(<SectionUnavailableArt />);

    const svg = container.querySelector("svg")!;
    expect(svg.getAttribute("aria-hidden")).toBe("true");
    expect(svg.getAttribute("focusable")).toBe("false");
  });

  it("draws no lettering — the sentence beside it does the talking", () => {
    const { container } = render(<SectionUnavailableArt />);

    expect(container.querySelector("text")).toBeNull();
    expect(container.querySelector("title")).toBeNull();
  });

  it("is flat art, with no sketch filter", () => {
    const { container } = render(<SectionUnavailableArt />);

    expect(container.querySelector("filter")).toBeNull();
  });
});
