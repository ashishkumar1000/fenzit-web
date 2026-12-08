import { afterEach, describe, expect, it } from "bun:test";
import { cleanup, render } from "@testing-library/react";
import { FailedSplit } from "./FailedSplit";

// The one layout every failure with a scene shares. Its contract is order:
// the sentence and retry are what a reader needs, so they come first, and the
// drawing follows them. Pages rely on this instead of re-testing their own
// decoration.

afterEach(cleanup);

describe("FailedSplit", () => {
  it("puts the copy before the art in document order", () => {
    const { container } = render(
      <FailedSplit>
        <p>This page could not load.</p>
      </FailedSplit>,
    );

    const copy = container.querySelector("p")!;
    const art = container.querySelector("svg")!;
    expect(copy.compareDocumentPosition(art) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("draws the section scene by default", () => {
    const { container } = render(
      <FailedSplit>
        <p>This page could not load.</p>
      </FailedSplit>,
    );

    expect(container.querySelector('svg[aria-hidden="true"]')).toBeTruthy();
    expect(container.querySelector('filter[id$="-sketch"]')).toBeTruthy();
  });

  it("takes the scene a surface passes instead", () => {
    const { container } = render(
      <FailedSplit art={<span data-testid="own-scene" />}>
        <p>This page could not load.</p>
      </FailedSplit>,
    );

    expect(container.querySelector("svg")).toBeNull();
    expect(container.querySelector('[data-testid="own-scene"]')).toBeTruthy();
  });

  it("draws nothing when the surface wants words alone", () => {
    const { container } = render(
      <FailedSplit art={false}>
        <p>This page could not load.</p>
      </FailedSplit>,
    );

    expect(container.querySelector("p")).toBeTruthy();
    expect(container.querySelector("svg")).toBeNull();
  });
});
