import { afterEach, describe, expect, it } from "bun:test";
import { cleanup, render } from "@testing-library/react";
import { SectionUnavailableArt } from "./SectionUnavailableArt";

// The shared "section could not load" scene. It carries no information, so
// these tests pin the two things that must not drift: it is hidden from
// assistive technology, and it stays one quiet drawing — no lettering, and one
// uniquely named sketch filter per mount.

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

  it("carries its own sketch filter, whatever the mount is named", () => {
    const { container } = render(<SectionUnavailableArt />);

    const filter = container.querySelector('filter[id$="-sketch"]');
    expect(filter).toBeTruthy();
    expect(filter?.querySelector("feTurbulence")).toBeTruthy();
    expect(filter?.querySelector("feDisplacementMap")).toBeTruthy();
    // The drawing actually uses it: a filter nothing points at is dead paint.
    expect(container.querySelector(`g[filter="url(#${filter!.getAttribute("id")})"]`)).toBeTruthy();
  });

  it("names the filter per mount, so two scenes on one page never share it", () => {
    const { container } = render(
      <>
        <SectionUnavailableArt />
        <SectionUnavailableArt />
      </>,
    );

    const ids = [...container.querySelectorAll("filter")].map((filter) =>
      filter.getAttribute("id"),
    );
    expect(ids).toHaveLength(2);
    expect(ids[0]).not.toBe(ids[1]);
  });
});
