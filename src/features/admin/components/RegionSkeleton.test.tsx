import { afterEach, describe, expect, it } from "bun:test";
import { cleanup, render, screen } from "@testing-library/react";
import {
  RegionDetailSkeleton,
  RegionFormSkeleton,
  RegionRowsSkeleton,
  RegionStatSkeleton,
  RegionTableSkeleton,
  RegionTilesSkeleton,
} from "./RegionSkeleton";

// The region skeleton recipes mirror the shape and count of the real regions
// while reloading. They are purely decorative: no heading, role, image or
// text reaches the accessibility tree, and every leaf block is aria-hidden.

afterEach(cleanup);

function hiddenCount(container: HTMLElement): number {
  return container.querySelectorAll("[aria-hidden='true']").length;
}

function expectDecorative(container: HTMLElement): void {
  expect(container.textContent).toBe("");
  expect(screen.queryByRole("img")).toBeNull();
  expect(screen.queryByRole("heading")).toBeNull();
  expect(screen.queryByRole("status")).toBeNull();
  expect(screen.queryByRole("alert")).toBeNull();
}

describe("RegionTableSkeleton", () => {
  it("renders a header line plus the default seven rows of six cells", () => {
    const { container } = render(<RegionTableSkeleton />);
    expectDecorative(container);
    // One card with a header block and a list of 7 rows x 6 cells.
    expect(hiddenCount(container)).toBe(1 + 1 + 7 + 7 * 6);
  });

  it("honours custom row and column counts, including zero rows", () => {
    const { container } = render(<RegionTableSkeleton rows={2} columns={[1, 1, 1]} />);
    expect(hiddenCount(container)).toBe(1 + 1 + 2 + 2 * 3);
    cleanup();

    const empty = render(<RegionTableSkeleton rows={0} columns={[1]} />);
    expect(hiddenCount(empty.container)).toBe(2);
  });
});

describe("RegionRowsSkeleton", () => {
  it("renders only the table rows with the requested geometry", () => {
    const { container } = render(<RegionRowsSkeleton rows={3} columns={[2, "30%"]} />);
    expectDecorative(container);
    expect(hiddenCount(container)).toBe(1 + 3 + 3 * 2);
    expect(container.firstElementChild?.children).toHaveLength(3);
  });
});

describe("RegionTilesSkeleton", () => {
  it("renders four tiles by default, each standing in three lines", () => {
    const { container } = render(<RegionTilesSkeleton />);
    expectDecorative(container);
    expect(hiddenCount(container)).toBe(4 * 3);
    expect(container.firstElementChild?.children).toHaveLength(4);
  });

  it("supports a zero-tile boundary", () => {
    const { container } = render(<RegionTilesSkeleton tiles={0} />);
    expect(hiddenCount(container)).toBe(0);
    expect(container.firstElementChild?.children).toHaveLength(0);
  });
});

describe("RegionStatSkeleton", () => {
  it("renders the three stat blocks as decoration only", () => {
    const { container } = render(<RegionStatSkeleton />);
    expectDecorative(container);
    expect(hiddenCount(container)).toBe(3);
  });
});

describe("RegionDetailSkeleton", () => {
  it("renders two heading lines and the five-row field panel", () => {
    const { container } = render(<RegionDetailSkeleton />);
    expectDecorative(container);
    // 2 lines + panel heading + list(5 rows x 3 cells) with wrappers.
    expect(hiddenCount(container)).toBe(2 + 1 + 1 + 5 + 5 * 3);
  });
});

describe("RegionFormSkeleton", () => {
  it("renders five label+field rows by default and accepts a custom count", () => {
    const { container } = render(<RegionFormSkeleton />);
    expectDecorative(container);
    expect(hiddenCount(container)).toBe(5 + 5 * 2);
    cleanup();

    const custom = render(<RegionFormSkeleton fields={3} />);
    expectDecorative(custom.container);
    expect(hiddenCount(custom.container)).toBe(3 + 3 * 2);
  });
});
