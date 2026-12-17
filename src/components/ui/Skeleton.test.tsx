import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, jest } from "bun:test";
import { readFileSync } from "node:fs";
import {
  SKELETON_DELAY_MS,
  SKELETON_MIN_DISPLAY_MS,
  SkeletonBlock,
  SkeletonDelay,
  SkeletonList,
  SkeletonRow,
  SkeletonSlot,
} from "./Skeleton";

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

afterEach(() => {
  jest.useRealTimers();
});

// The two binding thresholds from the loading cases (100–300ms shows no
// skeleton; once shown, 500ms minimum), pinned as the contract.
describe("Skeleton thresholds", () => {
  it("carries the loading cases' 300ms delay and 500ms minimum display", () => {
    expect(SKELETON_DELAY_MS).toBe(300);
    expect(SKELETON_MIN_DISPLAY_MS).toBe(500);
  });
});

describe("SkeletonDelay", () => {
  it("shows nothing until the wait passes the 300ms delay", async () => {
    const view = render(
      <SkeletonDelay show>
        <p>skeleton line</p>
      </SkeletonDelay>,
    );

    expect(screen.queryByText("skeleton line")).toBeNull();

    await act(async () => {
      await sleep(SKELETON_DELAY_MS + 80);
    });
    expect(screen.getByText("skeleton line")).toBeInTheDocument();
    view.unmount();
  });

  it("keeps a shown skeleton for the 500ms minimum after the data arrives", async () => {
    const view = render(
      <SkeletonDelay show>
        <p>skeleton line</p>
      </SkeletonDelay>,
    );

    await act(async () => {
      await sleep(SKELETON_DELAY_MS + 80);
    });
    expect(screen.getByText("skeleton line")).toBeInTheDocument();

    // The data arrives while the skeleton has barely been up: it must stay
    // until it has been visible for 500ms, so it reads as a state.
    view.rerender(
      <SkeletonDelay show={false}>
        <p>skeleton line</p>
      </SkeletonDelay>,
    );
    await act(async () => {
      await sleep(120);
    });
    expect(screen.getByText("skeleton line")).toBeInTheDocument();

    await act(async () => {
      await sleep(SKELETON_MIN_DISPLAY_MS);
    });
    expect(screen.queryByText("skeleton line")).toBeNull();
    view.unmount();
  });

  it("never appears when the wait ends inside the delay", async () => {
    const view = render(
      <SkeletonDelay show>
        <p>skeleton line</p>
      </SkeletonDelay>,
    );

    await act(async () => {
      await sleep(100);
    });
    view.rerender(
      <SkeletonDelay show={false}>
        <p>skeleton line</p>
      </SkeletonDelay>,
    );
    await act(async () => {
      await sleep(SKELETON_DELAY_MS + 100);
    });
    expect(screen.queryByText("skeleton line")).toBeNull();
    view.unmount();
  });
});

describe("Skeleton primitives: decorative sizing contract", () => {
  it("keeps every block out of the accessibility tree and applies px or string sizes", () => {
    const { container } = render(
      <>
        <SkeletonBlock width={120} height={12} radius="xs" />
        <SkeletonBlock width="45%" height={9} radius="circle" />
      </>,
    );
    const spans = Array.from(container.querySelectorAll("span"));
    expect(spans).toHaveLength(2);
    expect(spans[0]).toHaveAttribute("aria-hidden", "true");
    expect(spans[0]?.style.width).toBe("120px");
    expect(spans[0]?.style.height).toBe("12px");
    expect(spans[1]?.style.width).toBe("45%");
    expect(spans[0]).toHaveTextContent("");
    expect(screen.queryByRole("img")).toBeNull();
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("sizes number cells as flex weights and string cells as fixed widths", () => {
    const { container } = render(<SkeletonRow cells={[2.5, "20px", 1]} height={14} />);
    const row = container.firstElementChild as HTMLElement;
    expect(row).toHaveAttribute("aria-hidden", "true");
    expect(row.children).toHaveLength(3);
    const cells = Array.from(row.children) as HTMLElement[];
    expect(cells[0]?.style.flex).toBe("2.5 1 0%");
    expect(cells[0]?.style.height).toBe("14px");
    expect(cells[1]?.style.width).toBe("20px");
    expect(cells[1]?.style.flex).toBe("0 0 auto");
    expect(cells[2]?.style.flex).toBe("1 1 0%");
  });

  it("builds the rows/cells shorthand and lets children replace it", () => {
    const { container } = render(<SkeletonList rows={3} cells={[1, "12px"]} />);
    const list = container.firstElementChild as HTMLElement;
    expect(list).toHaveAttribute("aria-hidden", "true");
    expect(list.children).toHaveLength(3);
    expect(list.children[0]?.children).toHaveLength(2);
    expect(list.children[0]).toHaveAttribute("aria-hidden", "true");
    cleanup();

    const custom = render(
      <SkeletonList rows={3} cells={[1]}>
        <span data-testid="custom-row">row</span>
      </SkeletonList>,
    );
    expect(custom.getByTestId("custom-row")).toBeInTheDocument();
    expect((custom.container.firstElementChild as HTMLElement).children).toHaveLength(1);
  });

  it("renders no rows when rows is zero or omitted", () => {
    const { container } = render(
      <>
        <SkeletonList rows={0} cells={[1]} />
        <SkeletonList cells={[1]} />
      </>,
    );
    const lists = Array.from(container.children) as HTMLElement[];
    expect(lists[0]?.children).toHaveLength(0);
    expect(lists[1]?.children).toHaveLength(0);
  });
});

describe("SkeletonSlot", () => {
  it("keeps live children unwrapped while not loading, even before the delay", () => {
    jest.useFakeTimers();
    const view = render(
      <SkeletonSlot show skeleton={<p>slot skeleton</p>}>
        <p>live content</p>
      </SkeletonSlot>,
    );
    expect(screen.getByText("live content")).toBeInTheDocument();
    expect(screen.queryByText("slot skeleton")).toBeNull();
    expect(view.container.firstElementChild?.tagName).toBe("P");
    act(() => {
      jest.advanceTimersByTime(SKELETON_DELAY_MS - 1);
    });
    expect(screen.getByText("live content")).toBeInTheDocument();
    expect(screen.queryByText("slot skeleton")).toBeNull();
  });

  it("swaps in the skeleton after the delay and holds it for the minimum display", () => {
    jest.useFakeTimers();
    const view = render(
      <SkeletonSlot show skeleton={<p>slot skeleton</p>}>
        <p>live content</p>
      </SkeletonSlot>,
    );
    expect(screen.queryByText("slot skeleton")).toBeNull();
    act(() => {
      jest.advanceTimersByTime(SKELETON_DELAY_MS);
    });
    expect(screen.getByText("slot skeleton")).toBeInTheDocument();
    expect(screen.queryByText("live content")).toBeNull();

    // Data lands immediately after the skeleton appears: it still holds for
    // the 500ms minimum before the live content returns, never flashing away.
    view.rerender(
      <SkeletonSlot show={false} skeleton={<p>slot skeleton</p>}>
        <p>live content</p>
      </SkeletonSlot>,
    );
    expect(screen.getByText("slot skeleton")).toBeInTheDocument();
    act(() => {
      jest.advanceTimersByTime(SKELETON_MIN_DISPLAY_MS - 50);
    });
    expect(screen.getByText("slot skeleton")).toBeInTheDocument();
    act(() => {
      jest.advanceTimersByTime(100);
    });
    expect(screen.queryByText("slot skeleton")).toBeNull();
    expect(screen.getByText("live content")).toBeInTheDocument();
  });
});

describe("SkeletonSlot: minimum display already spent", () => {
  it("takes the skeleton down immediately when the data lands after the minimum", () => {
    jest.useFakeTimers();
    const view = render(
      <SkeletonSlot show skeleton={<p>slot skeleton</p>}>
        <p>live content</p>
      </SkeletonSlot>,
    );
    act(() => {
      jest.advanceTimersByTime(SKELETON_DELAY_MS);
    });
    expect(screen.getByText("slot skeleton")).toBeInTheDocument();
    act(() => {
      jest.setSystemTime(Date.now() + SKELETON_MIN_DISPLAY_MS + 80);
    });
    view.rerender(
      <SkeletonSlot show={false} skeleton={<p>slot skeleton</p>}>
        <p>live content</p>
      </SkeletonSlot>,
    );
    expect(screen.queryByText("slot skeleton")).toBeNull();
    expect(screen.getByText("live content")).toBeInTheDocument();
  });
});

// The shimmer is CSS motion, so its reduced-motion fallback lives in the
// stylesheet: the sweep ships under the no-preference gate, and a reduce
// block replaces it with static sunken blocks (CAP-7).
describe("reduced motion", () => {
  it("falls back to static sunken blocks in the shimmer's stylesheet", () => {
    const css = readFileSync(new URL("./Skeleton.module.css", import.meta.url), "utf8");

    expect(css).toContain("@media (prefers-reduced-motion: no-preference)");
    expect(css).toContain("skeleton-shimmer");
    const reduceBlock = css.split("@media (prefers-reduced-motion: reduce)")[1] ?? "";
    expect(reduceBlock).toContain("background-image: none");
    expect(reduceBlock).toContain("var(--color-surface-sunken)");
  });
});
