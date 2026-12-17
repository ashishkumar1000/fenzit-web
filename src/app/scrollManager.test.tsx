import { afterAll, afterEach, beforeAll, describe, expect, it } from "bun:test";
import { StrictMode } from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { routes } from "./router";
import { hashElementId, hashTarget, scrollToHash } from "./ScrollManager";

// Hash deep links must land on their section on a direct load, on a router
// navigation from another page, and on a same-page jump. Ordinary routes must
// still open at the top, and a hashed location must not be scrolled twice.

type ScrollCall = { id: string; options: ScrollIntoViewOptions | undefined };
type ScrollToCall = { x: number; y: number; behavior: ScrollBehavior | undefined };

const originalFetch = globalThis.fetch;
const originalScrollIntoView = Element.prototype.scrollIntoView;
const originalScrollTo = window.scrollTo;

beforeAll(() => {
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    throw new TypeError(`offline in tests: ${String(input)}`);
  }) as unknown as typeof fetch;
});

afterAll(() => {
  globalThis.fetch = originalFetch;
});

afterEach(() => {
  cleanup();
  Element.prototype.scrollIntoView = originalScrollIntoView;
  window.scrollTo = originalScrollTo;
  document.body.innerHTML = "";
});

function spyScrolling(): {
  scrollIntoViews: ScrollCall[];
  scrollTos: ScrollToCall[];
} {
  const scrollIntoViews: ScrollCall[] = [];
  const scrollTos: ScrollToCall[] = [];
  Element.prototype.scrollIntoView = function scrollIntoView(
    this: Element,
    options?: boolean | ScrollIntoViewOptions,
  ) {
    scrollIntoViews.push({
      id: this.id,
      options: typeof options === "object" ? options : undefined,
    });
  };
  window.scrollTo = ((arg: ScrollToOptions | number, y?: number) => {
    if (typeof arg === "object") {
      scrollTos.push({
        x: Number(arg.left ?? 0),
        y: Number(arg.top ?? 0),
        behavior: arg.behavior,
      });
    } else {
      scrollTos.push({ x: arg, y: y ?? 0, behavior: undefined });
    }
  }) as typeof window.scrollTo;
  return { scrollIntoViews, scrollTos };
}

function topResetCalls(scrollTos: ScrollToCall[]): ScrollToCall[] {
  return scrollTos.filter((call) => call.x === 0 && call.y === 0);
}

function renderAt(path: string): ReturnType<typeof createMemoryRouter> {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(<RouterProvider router={router} />);
  return router;
}

async function findHome(): Promise<void> {
  await screen.findByRole(
    "heading",
    { level: 1, name: /run your jobs, attendance and leave/i },
    { timeout: 3000 },
  );
}

describe("hash helpers", () => {
  it("decodes the fragment into an element id and rejects empty or bad values", () => {
    expect(hashElementId("#features")).toBe("features");
    expect(hashElementId("#get-app")).toBe("get-app");
    expect(hashElementId("#call%2Dback")).toBe("call-back");
    expect(hashElementId("#a%20b")).toBe("a b");
    expect(hashElementId("")).toBeNull();
    expect(hashElementId("#")).toBeNull();
    expect(hashElementId("features")).toBeNull();
    expect(hashElementId("#%E0%A4%A")).toBeNull();
  });

  it("finds only existing elements and scrolls them instantly without moving focus", () => {
    const target = document.createElement("section");
    target.id = "features";
    document.body.append(target);
    const button = document.createElement("button");
    document.body.append(button);
    button.focus();
    const { scrollIntoViews } = spyScrolling();

    expect(hashTarget("#features")).toBe(target);
    expect(hashTarget("#missing")).toBeNull();
    expect(hashTarget("#%E0%A4%A")).toBeNull();
    expect(scrollToHash("#missing")).toBe(false);
    expect(scrollToHash("#%E0%A4%A")).toBe(false);
    expect(scrollToHash("#features")).toBe(true);

    expect(scrollIntoViews).toEqual([
      {
        id: "features",
        options: { block: "start", inline: "nearest", behavior: "instant" },
      },
    ]);
    expect(document.activeElement).toBe(button);
  });

  it("scrolls to an encoded id", () => {
    const target = document.createElement("section");
    target.id = "call back";
    document.body.append(target);
    const { scrollIntoViews } = spyScrolling();

    expect(scrollToHash("#call%20back")).toBe(true);
    expect(scrollIntoViews.map((call) => call.id)).toEqual(["call back"]);
  });
});

describe.each(["#features", "#how-it-works", "#faq", "#get-app"])(
  "initial hash load at /%s",
  (hash) => {
    it(`scrolls to ${hash.slice(1)} once and never resets to the top`, async () => {
      const { scrollIntoViews, scrollTos } = spyScrolling();
      renderAt(`/${hash}`);
      await findHome();

      expect(scrollIntoViews).toEqual([
        {
          id: hash.slice(1),
          options: { block: "start", inline: "nearest", behavior: "instant" },
        },
      ]);
      expect(topResetCalls(scrollTos)).toEqual([]);
    });
  },
);

describe("hash navigation after mount", () => {
  it("scrolls to the section on a cross-page router navigation", async () => {
    const { scrollIntoViews, scrollTos } = spyScrolling();
    const router = renderAt("/pricing");
    await screen.findByRole("heading", { level: 1, name: "Pricing" });
    scrollIntoViews.length = 0;
    scrollTos.length = 0;

    await act(async () => {
      await router.navigate("/#get-app");
    });
    await findHome();

    expect(scrollIntoViews).toEqual([
      {
        id: "get-app",
        options: { block: "start", inline: "nearest", behavior: "instant" },
      },
    ]);
    expect(topResetCalls(scrollTos)).toEqual([]);
    expect(document.activeElement).not.toBe(document.getElementById("get-app"));
  });

  it("scrolls on a same-page hash navigation without restoring to the top", async () => {
    const { scrollIntoViews, scrollTos } = spyScrolling();
    const router = renderAt("/");
    await findHome();
    scrollIntoViews.length = 0;
    scrollTos.length = 0;

    await act(async () => {
      await router.navigate("/#how-it-works");
    });

    expect(scrollIntoViews).toEqual([
      {
        id: "how-it-works",
        options: { block: "start", inline: "nearest", behavior: "instant" },
      },
    ]);
    expect(topResetCalls(scrollTos)).toEqual([]);
  });

  it("scrolls again when going forward back to a hashed location", async () => {
    const { scrollIntoViews } = spyScrolling();
    const router = renderAt("/pricing");
    await screen.findByRole("heading", { level: 1, name: "Pricing" });

    await act(async () => {
      await router.navigate("/#faq");
    });
    await findHome();
    await act(async () => {
      await router.navigate(-1);
    });
    await screen.findByRole("heading", { level: 1, name: "Pricing" });
    scrollIntoViews.length = 0;
    await act(async () => {
      await router.navigate(1);
    });
    await findHome();

    expect(scrollIntoViews.map((call) => call.id)).toEqual(["faq"]);
  });

  it("keeps the skip link target working as a hashed navigation", async () => {
    const { scrollIntoViews } = spyScrolling();
    const router = renderAt("/");
    await findHome();
    scrollIntoViews.length = 0;

    await act(async () => {
      await router.navigate("/#main");
    });

    expect(scrollIntoViews.map((call) => call.id)).toEqual(["main"]);
    expect(document.activeElement).not.toBe(document.getElementById("main"));
  });

  it("starts an ordinary route change at the top and does not scroll to a hash", async () => {
    const { scrollIntoViews, scrollTos } = spyScrolling();
    renderAt("/attendance");

    fireEvent.click(screen.getByRole("link", { name: "AC service" }));
    await screen.findByRole("heading", { level: 1, name: /AC service software/i });

    expect(topResetCalls(scrollTos)).toContainEqual({
      x: 0,
      y: 0,
      behavior: undefined,
    });
    expect(scrollIntoViews).toEqual([]);
  });

  it("opens an unknown fragment at the top instead of keeping the previous scroll", async () => {
    const { scrollIntoViews, scrollTos } = spyScrolling();
    const router = renderAt("/pricing");
    await screen.findByRole("heading", { level: 1, name: "Pricing" });
    scrollTos.length = 0;

    await act(async () => {
      await router.navigate("/#not-on-the-page");
    });
    await findHome();

    expect(topResetCalls(scrollTos)).toContainEqual({
      x: 0,
      y: 0,
      behavior: "instant",
    });
    expect(scrollIntoViews).toEqual([]);
  });

  it("scrolls once when a late hash target appears in the app root", async () => {
    const { scrollIntoViews, scrollTos } = spyScrolling();
    const root = document.createElement("div");
    root.id = "root";
    document.body.append(root);
    const router = createMemoryRouter(routes, { initialEntries: ["/#late-target"] });
    render(<RouterProvider router={router} />, { container: root });
    await findHome();
    expect(document.getElementById("root")).toBe(root);
    // Flush any mutation callbacks queued while the route was settling.
    await act(async () => {
      await Promise.resolve();
    });
    expect(topResetCalls(scrollTos)).toContainEqual({
      x: 0,
      y: 0,
      behavior: "instant",
    });

    scrollIntoViews.length = 0;
    scrollTos.length = 0;

    // A target outside the app root is outside the observer's scope.
    const outside = document.createElement("section");
    outside.id = "late-target";
    document.body.append(outside);
    await act(async () => {
      await Promise.resolve();
    });
    expect(scrollIntoViews).toEqual([]);

    const target = document.createElement("section");
    target.id = "late-target";
    await act(async () => {
      root.append(target);
      await Promise.resolve();
    });

    expect(scrollIntoViews).toEqual([
      {
        id: "late-target",
        options: { block: "start", inline: "nearest", behavior: "instant" },
      },
    ]);

    // The observer disconnects after the successful scroll.
    const duplicate = document.createElement("section");
    duplicate.id = "late-target";
    await act(async () => {
      root.append(duplicate);
      await Promise.resolve();
    });
    expect(scrollIntoViews).toHaveLength(1);
  });

  it("stops waiting for a late target after navigating away", async () => {
    const { scrollIntoViews } = spyScrolling();
    const router = renderAt("/#late-target");
    await findHome();

    await act(async () => {
      await router.navigate("/pricing");
    });
    await screen.findByRole("heading", { level: 1, name: "Pricing" });
    scrollIntoViews.length = 0;

    const target = document.createElement("section");
    target.id = "late-target";
    await act(async () => {
      document.body.append(target);
      await Promise.resolve();
    });

    expect(scrollIntoViews).toEqual([]);
  });

  it("stops waiting for a late target after unmounting the router", async () => {
    const { scrollIntoViews } = spyScrolling();
    const router = createMemoryRouter(routes, { initialEntries: ["/#late-target"] });
    const { unmount } = render(<RouterProvider router={router} />);
    await findHome();
    scrollIntoViews.length = 0;

    unmount();
    const target = document.createElement("section");
    target.id = "late-target";
    await act(async () => {
      document.body.append(target);
      await Promise.resolve();
    });

    expect(scrollIntoViews).toEqual([]);
  });

  it("resets to the top without throwing on a malformed fragment route", async () => {
    const { scrollIntoViews, scrollTos } = spyScrolling();
    const router = renderAt("/pricing");
    await screen.findByRole("heading", { level: 1, name: "Pricing" });
    scrollTos.length = 0;

    await act(async () => {
      await router.navigate("/#%E0%A4%A");
    });
    await findHome();

    expect(topResetCalls(scrollTos)).toContainEqual({
      x: 0,
      y: 0,
      behavior: "instant",
    });
    expect(scrollIntoViews).toEqual([]);
  });

  it("scrolls a ready hash target exactly once under StrictMode", async () => {
    const { scrollIntoViews, scrollTos } = spyScrolling();
    const router = createMemoryRouter(routes, { initialEntries: ["/#features"] });
    render(
      <StrictMode>
        <RouterProvider router={router} />
      </StrictMode>,
    );
    await findHome();

    expect(scrollIntoViews).toEqual([
      {
        id: "features",
        options: { block: "start", inline: "nearest", behavior: "instant" },
      },
    ]);
    expect(topResetCalls(scrollTos)).toEqual([]);
  });
});
