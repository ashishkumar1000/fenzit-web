import { afterEach, describe, expect, it } from "bun:test";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { ConsoleFilterDropdown, type DropdownOption } from "./ConsoleFilterDropdown";

const OPTIONS: DropdownOption[] = [
  { value: "created_new", text: "Newest Added" },
  { value: "name_za", text: "Name (Z to A)" },
];

afterEach(cleanup);

function renderDropdown(apply: (value: string) => void = () => {}, showSearch = false): void {
  render(
    <ConsoleFilterDropdown
      label="Sort"
      valueLabel="Newest Added"
      value="created_new"
      defaultValue="created_new"
      options={OPTIONS}
      apply={apply}
      searchPlaceholder={showSearch ? "Search options..." : undefined}
      showSearch={showSearch}
    />,
  );
}

function rect(left: number, top: number, width: number, height: number): DOMRect {
  return {
    left,
    top,
    width,
    height,
    right: left + width,
    bottom: top + height,
    x: left,
    y: top,
    toJSON: () => ({}),
  } as DOMRect;
}

type PanelGeometry = {
  viewportWidth: number;
  viewportHeight: number;
  wrapLeft: number;
  wrapTop: number;
  panelWidth: number;
  panelHeight: number;
  expandedInnerWidth?: number;
  searchHeight?: number;
  footerHeight?: number;
};

// Mocks the trigger wrapper and panel boxes so happy-dom (which has no layout
// engine) exercises the same measurement/clamp code the browser runs. The
// panel's rendered height follows its inline maxHeight, like the CSS grid does,
// and the search/footer chrome rows report their fixed heights. Async runs can
// await a scroll frame without tearing the mock down early.
function withMockedPanelGeometry(
  geometry: PanelGeometry,
  run: (geometry: PanelGeometry) => void | Promise<void>,
): void | Promise<void> {
  const originalRect = Element.prototype.getBoundingClientRect;
  const originalWidth = window.innerWidth;
  const originalHeight = window.innerHeight;
  const originalClientWidth = Object.getOwnPropertyDescriptor(
    document.documentElement,
    "clientWidth",
  );
  const originalClientHeight = Object.getOwnPropertyDescriptor(
    document.documentElement,
    "clientHeight",
  );
  Object.defineProperty(window, "innerWidth", {
    configurable: true,
    get: () => geometry.expandedInnerWidth ?? geometry.viewportWidth,
  });
  Object.defineProperty(window, "innerHeight", {
    configurable: true,
    get: () => geometry.viewportHeight,
  });
  Object.defineProperty(document.documentElement, "clientWidth", {
    configurable: true,
    get: () => geometry.viewportWidth,
  });
  Object.defineProperty(document.documentElement, "clientHeight", {
    configurable: true,
    get: () => geometry.viewportHeight,
  });
  const trigger = screen.getByRole("button", { name: /Sort/ });
  const wrap = trigger.parentElement as HTMLElement;
  wrap.getBoundingClientRect = () => rect(geometry.wrapLeft, geometry.wrapTop, 120, 38);
  Element.prototype.getBoundingClientRect = function (this: Element) {
    if (this.getAttribute("role") === "group") {
      const panel = this as HTMLElement;
      const maxHeight = parseFloat(panel.style.maxHeight);
      const height = Number.isFinite(maxHeight)
        ? Math.min(geometry.panelHeight, maxHeight)
        : geometry.panelHeight;
      const left = geometry.wrapLeft + (parseFloat(panel.style.left) || 0);
      const top =
        panel.style.top === "auto"
          ? geometry.wrapTop + 38 - (parseFloat(panel.style.bottom) || 0) - height
          : geometry.wrapTop + (parseFloat(panel.style.top) || 46);
      return rect(left, top, geometry.panelWidth, height);
    }
    const parent = this.parentElement;
    if (parent?.getAttribute("role") === "group") {
      const parentRect = parent.getBoundingClientRect();
      if (this.querySelector('input[type="search"]')) {
        return rect(
          parentRect.left,
          parentRect.top,
          geometry.panelWidth,
          geometry.searchHeight ?? 0,
        );
      }
      if (this === parent.lastElementChild) {
        const footerHeight = geometry.footerHeight ?? 0;
        return rect(
          parentRect.left,
          parentRect.bottom - footerHeight,
          geometry.panelWidth,
          footerHeight,
        );
      }
    }
    return originalRect.call(this);
  };
  const restore = (): void => {
    Element.prototype.getBoundingClientRect = originalRect;
    Object.defineProperty(window, "innerWidth", { configurable: true, value: originalWidth });
    Object.defineProperty(window, "innerHeight", { configurable: true, value: originalHeight });
    if (originalClientWidth) {
      Object.defineProperty(document.documentElement, "clientWidth", originalClientWidth);
    } else {
      Reflect.deleteProperty(document.documentElement, "clientWidth");
    }
    if (originalClientHeight) {
      Object.defineProperty(document.documentElement, "clientHeight", originalClientHeight);
    } else {
      Reflect.deleteProperty(document.documentElement, "clientHeight");
    }
  };
  try {
    const result = run(geometry);
    if (result instanceof Promise) return result.finally(restore);
  } catch (error) {
    restore();
    throw error;
  }
  restore();
}

function nextFrame(): Promise<void> {
  return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}

describe("ConsoleFilterDropdown: horizontal viewport fit", () => {
  it("shifts a panel left when the trigger sits at the left edge of a phone", () => {
    renderDropdown();
    withMockedPanelGeometry(
      {
        viewportWidth: 360,
        viewportHeight: 640,
        wrapLeft: 33,
        wrapTop: 100,
        panelWidth: 328,
        panelHeight: 455,
      },
      () => {
        fireEvent.click(screen.getByRole("button", { name: /Sort/ }));
        const panel = screen.getByRole("group", { name: "Sort" });
        // Panel left lands on the 16px gutter: 16 - wrapLeft(33) = -17px.
        expect(panel.style.left).toBe("-17px");
      },
    );
  });

  it("uses the layout viewport when the un-positioned panel briefly widens mobile innerWidth", () => {
    renderDropdown();
    // Mobile Chrome can report an expanded innerWidth because of the
    // first-paint overflow; the clamp must still fit the real layout width.
    withMockedPanelGeometry(
      {
        viewportWidth: 360,
        viewportHeight: 640,
        wrapLeft: 33,
        wrapTop: 100,
        panelWidth: 328,
        panelHeight: 455,
        expandedInnerWidth: 500,
      },
      () => {
        fireEvent.click(screen.getByRole("button", { name: /Sort/ }));
        const panel = screen.getByRole("group", { name: "Sort" });
        expect(panel.style.left).toBe("-17px");
      },
    );
  });

  it("pulls a panel back inside the right gutter when the trigger is near the right edge", () => {
    renderDropdown();
    withMockedPanelGeometry(
      {
        viewportWidth: 390,
        viewportHeight: 844,
        wrapLeft: 260,
        wrapTop: 100,
        panelWidth: 340,
        panelHeight: 455,
      },
      () => {
        fireEvent.click(screen.getByRole("button", { name: /Sort/ }));
        const panel = screen.getByRole("group", { name: "Sort" });
        // Max left is 390 - 16 - 340 = 34px: 34 - wrapLeft(260) = -226px.
        expect(panel.style.left).toBe("-226px");
      },
    );
  });

  it("leaves a panel alone when the trigger already sits inside the gutters", () => {
    renderDropdown();
    withMockedPanelGeometry(
      {
        viewportWidth: 390,
        viewportHeight: 844,
        wrapLeft: 33,
        wrapTop: 100,
        panelWidth: 340,
        panelHeight: 455,
      },
      () => {
        fireEvent.click(screen.getByRole("button", { name: /Sort/ }));
        const panel = screen.getByRole("group", { name: "Sort" });
        expect(panel.style.left).toBe("0px");
      },
    );
  });
});

describe("ConsoleFilterDropdown: vertical viewport fit", () => {
  it("places the panel below the trigger when it fits", () => {
    renderDropdown();
    withMockedPanelGeometry(
      {
        viewportWidth: 1280,
        viewportHeight: 800,
        wrapLeft: 100,
        wrapTop: 100,
        panelWidth: 340,
        panelHeight: 455,
      },
      () => {
        fireEvent.click(screen.getByRole("button", { name: /Sort/ }));
        const panel = screen.getByRole("group", { name: "Sort" });
        // Below: trigger bottom 138 + 8 = 146 in viewport; 146 - wrapTop 100.
        expect(panel.style.top).toBe("46px");
        expect(panel.style.maxHeight).toBe("455px");
      },
    );
  });

  it("flips the panel above the trigger when below is short and above has more room", () => {
    renderDropdown();
    withMockedPanelGeometry(
      {
        viewportWidth: 360,
        viewportHeight: 640,
        wrapLeft: 33,
        wrapTop: 450,
        panelWidth: 328,
        panelHeight: 455,
      },
      () => {
        fireEvent.click(screen.getByRole("button", { name: /Sort/ }));
        const panel = screen.getByRole("group", { name: "Sort" });
        // Above available = 450 - 8 - 16 = 426px; bottom anchor = wrap 38 + gap 8.
        expect(panel.style.maxHeight).toBe("426px");
        expect(panel.style.top).toBe("auto");
        expect(panel.style.bottom).toBe("46px");
      },
    );
  });

  it("constrains max-height to the larger side when neither above nor below fits the full panel", () => {
    renderDropdown();
    withMockedPanelGeometry(
      {
        viewportWidth: 360,
        viewportHeight: 640,
        wrapLeft: 33,
        wrapTop: 340,
        panelWidth: 328,
        panelHeight: 455,
      },
      () => {
        fireEvent.click(screen.getByRole("button", { name: /Sort/ }));
        const panel = screen.getByRole("group", { name: "Sort" });
        // Below 238px, above 316px -> flip above and cap at 316px.
        expect(panel.style.maxHeight).toBe("316px");
        expect(panel.style.top).toBe("auto");
        expect(panel.style.bottom).toBe("46px");
      },
    );
  });

  it("keeps a bottom-of-page trigger's panel above it with the footer inside the viewport", () => {
    renderDropdown();
    withMockedPanelGeometry(
      {
        viewportWidth: 360,
        viewportHeight: 640,
        wrapLeft: 33,
        wrapTop: 560,
        panelWidth: 328,
        panelHeight: 455,
      },
      () => {
        fireEvent.click(screen.getByRole("button", { name: /Sort/ }));
        const panel = screen.getByRole("group", { name: "Sort" });
        expect(panel.style.maxHeight).toBe("455px");
        expect(panel.style.top).toBe("auto");
        expect(panel.style.bottom).toBe("46px");
      },
    );
  });

  it("clamps an above panel to the bottom gutter when the trigger scrolls below the viewport", () => {
    renderDropdown();
    withMockedPanelGeometry(
      {
        viewportWidth: 390,
        viewportHeight: 844,
        wrapLeft: 197,
        wrapTop: 890,
        panelWidth: 340,
        panelHeight: 223,
      },
      () => {
        fireEvent.click(screen.getByRole("button", { name: /Sort/ }));
        const panel = screen.getByRole("group", { name: "Sort" });
        // Natural 223px fits above; bottom clamps to 844 - 16 = 828px, so the
        // relative bottom offset is wrap bottom 928 - 828 = 100px.
        expect(panel.style.maxHeight).toBe("223px");
        expect(panel.style.top).toBe("auto");
        expect(panel.style.bottom).toBe("100px");
      },
    );
  });

  it("recalculates the clamp on resize", () => {
    renderDropdown();
    withMockedPanelGeometry(
      {
        viewportWidth: 360,
        viewportHeight: 800,
        wrapLeft: 33,
        wrapTop: 100,
        panelWidth: 328,
        panelHeight: 455,
      },
      (geometry) => {
        fireEvent.click(screen.getByRole("button", { name: /Sort/ }));
        const panel = screen.getByRole("group", { name: "Sort" });
        expect(panel.style.maxHeight).toBe("455px");
        expect(panel.style.top).toBe("46px");

        geometry.viewportHeight = 360;
        fireEvent(window, new Event("resize"));
        // Below now has 360 - 16 - 138 - 8 = 198px; max-height shrinks to fit.
        expect(panel.style.maxHeight).toBe("198px");
        expect(panel.style.top).toBe("46px");
      },
    );
  });

  it("keeps an above panel flush and inside the viewport when filtering shrinks it", () => {
    renderDropdown(() => {}, true);
    withMockedPanelGeometry(
      {
        viewportWidth: 360,
        viewportHeight: 640,
        wrapLeft: 33,
        wrapTop: 450,
        panelWidth: 328,
        panelHeight: 455,
        searchHeight: 62,
        footerHeight: 61,
      },
      (geometry) => {
        fireEvent.click(screen.getByRole("button", { name: /Sort/ }));
        const panel = screen.getByRole("group", { name: "Sort" });
        expect(panel.style.maxHeight).toBe("426px");
        expect(panel.style.top).toBe("auto");
        expect(panel.style.bottom).toBe("46px");
        const before = panel.getBoundingClientRect();
        expect(before.top).toBe(16);
        expect(before.bottom).toBe(442);
        expect(450 - before.bottom).toBe(8);

        // Simulate the option list shrinking after the search filters it.
        geometry.panelHeight = 199;
        fireEvent.change(screen.getByLabelText("Search options..."), {
          target: { value: "Newest" },
        });
        const after = panel.getBoundingClientRect();
        expect(after.height).toBe(199);
        expect(after.top).toBe(243);
        expect(after.bottom).toBe(442);
        expect(450 - after.bottom).toBe(8);
        expect(after.top).toBeGreaterThanOrEqual(16);
        expect(after.bottom).toBeLessThanOrEqual(640 - 16);
        const footer = panel.lastElementChild as HTMLElement;
        const footerRect = footer.getBoundingClientRect();
        expect(footerRect.top).toBeGreaterThanOrEqual(after.top);
        expect(footerRect.bottom).toBeLessThanOrEqual(after.bottom);
        expect(panel.style.top).toBe("auto");
        expect(panel.style.bottom).toBe("46px");
      },
    );
  });
});

describe("ConsoleFilterDropdown: scroll while open", () => {
  it("re-clamps an above panel on page scroll when its trigger moves below the viewport", async () => {
    renderDropdown();
    await withMockedPanelGeometry(
      {
        viewportWidth: 390,
        viewportHeight: 844,
        wrapLeft: 197,
        wrapTop: 641,
        panelWidth: 340,
        panelHeight: 223,
      },
      async (geometry) => {
        fireEvent.click(screen.getByRole("button", { name: /Sort/ }));
        const panel = screen.getByRole("group", { name: "Sort" });
        expect(panel.style.bottom).toBe("46px");
        expect(panel.getBoundingClientRect().top).toBe(410);

        geometry.wrapTop = 890;
        fireEvent(window, new Event("scroll"));
        await nextFrame();
        // The trigger is now below the viewport; the panel bottom clamps to
        // 844 - 16 = 828px: (wrap top 890 + 38) - 828 = 100px offset.
        expect(panel.style.maxHeight).toBe("223px");
        expect(panel.style.top).toBe("auto");
        expect(panel.style.bottom).toBe("100px");
        const result = panel.getBoundingClientRect();
        expect(result.top).toBe(605);
        expect(result.bottom).toBe(828);
        expect(result.top).toBeGreaterThanOrEqual(16);
        expect(result.bottom).toBeLessThanOrEqual(844 - 16);
        const footer = panel.lastElementChild as HTMLElement;
        const footerRect = footer.getBoundingClientRect();
        expect(footerRect.top).toBeGreaterThanOrEqual(result.top);
        expect(footerRect.bottom).toBeLessThanOrEqual(result.bottom);
      },
    );
  });

  it("ignores option-list scrolls but re-clamps on the next page scroll", async () => {
    renderDropdown(() => {}, true);
    await withMockedPanelGeometry(
      {
        viewportWidth: 360,
        viewportHeight: 640,
        wrapLeft: 33,
        wrapTop: 450,
        panelWidth: 328,
        panelHeight: 455,
        searchHeight: 62,
        footerHeight: 61,
      },
      async (geometry) => {
        fireEvent.click(screen.getByRole("button", { name: /Sort/ }));
        const panel = screen.getByRole("group", { name: "Sort" });
        const options = panel.querySelector("button[aria-pressed]")?.parentElement as HTMLElement;
        expect(options).not.toBeNull();
        expect(panel.style.bottom).toBe("46px");

        let captured = 0;
        const onCapture = (): void => {
          captured += 1;
        };
        window.addEventListener("scroll", onCapture, true);
        geometry.wrapTop = 890;
        fireEvent.scroll(options);
        await nextFrame();
        window.removeEventListener("scroll", onCapture, true);
        expect(captured).toBe(1);
        // Internal option scrolling leaves the placement untouched.
        expect(panel.style.maxHeight).toBe("426px");
        expect(panel.style.bottom).toBe("46px");

        fireEvent(window, new Event("scroll"));
        await nextFrame();
        // Now the page scroll re-places: maxHeight 455px, bottom clamp 624px,
        // offset (890 + 38) - 624 = 304px, top 169px.
        expect(panel.style.maxHeight).toBe("455px");
        expect(panel.style.bottom).toBe("304px");
        const result = panel.getBoundingClientRect();
        expect(result.top).toBe(169);
        expect(result.bottom).toBe(624);
        expect(result.bottom).toBeLessThanOrEqual(640 - 16);
      },
    );
  });

  it("removes its window scroll listener when closed and when unmounted", () => {
    type AddListener = (
      this: Window,
      type: string,
      listener: EventListenerOrEventListenerObject,
      options?: boolean | AddEventListenerOptions,
    ) => void;
    type RemoveListener = (
      this: Window,
      type: string,
      listener: EventListenerOrEventListenerObject,
      options?: boolean | EventListenerOptions,
    ) => void;
    const originalAdd = window.addEventListener as unknown as AddListener;
    const originalRemove = window.removeEventListener as unknown as RemoveListener;
    const added: Array<{
      listener: EventListenerOrEventListenerObject;
      options?: boolean | AddEventListenerOptions;
    }> = [];
    const removed: Array<{
      listener: EventListenerOrEventListenerObject;
      options?: boolean | EventListenerOptions;
    }> = [];
    const addSpy: AddListener = function (type, listener, options) {
      if (type === "scroll") added.push({ listener, options });
      originalAdd.call(window, type, listener, options);
    };
    const removeSpy: RemoveListener = function (type, listener, options) {
      if (type === "scroll") removed.push({ listener, options });
      originalRemove.call(window, type, listener, options);
    };
    window.addEventListener = addSpy as unknown as typeof window.addEventListener;
    window.removeEventListener = removeSpy as unknown as typeof window.removeEventListener;
    try {
      renderDropdown();
      const trigger = screen.getByRole("button", { name: /Sort/ });
      fireEvent.click(trigger);
      expect(added.length).toBe(1);
      expect(added[0].options).toEqual({ passive: true, capture: true });

      fireEvent.click(trigger);
      expect(removed.length).toBe(1);
      expect(removed[0].listener).toBe(added[0].listener);
      expect(removed[0].options).toEqual({ capture: true });

      fireEvent.click(trigger);
      expect(added.length).toBe(2);
      cleanup();
      expect(removed.length).toBe(2);
      expect(removed[1].listener).toBe(added[1].listener);
    } finally {
      window.addEventListener = originalAdd as unknown as typeof window.addEventListener;
      window.removeEventListener = originalRemove as unknown as typeof window.removeEventListener;
    }
  });
});

describe("ConsoleFilterDropdown: short viewport fallback", () => {
  it("fits the panel to the viewport when neither side holds chrome plus an option row", () => {
    renderDropdown(() => {}, true);
    withMockedPanelGeometry(
      {
        viewportWidth: 568,
        viewportHeight: 320,
        wrapLeft: 33,
        wrapTop: 140,
        panelWidth: 340,
        panelHeight: 455,
        searchHeight: 62,
        footerHeight: 61,
      },
      () => {
        fireEvent.click(screen.getByRole("button", { name: /Sort/ }));
        const panel = screen.getByRole("group", { name: "Sort" });
        // Below 118px and above 116px both miss chrome 123 + min options 60.
        expect(panel.style.maxHeight).toBe("288px");
        // Viewport-fit panel clamps to the 16px top gutter: 16 - wrapTop 140.
        expect(panel.style.top).toBe("-124px");
        expect(panel.style.bottom).toBe("");
      },
    );
  });

  it("keeps a viewport-fit panel inside the 16px gutters at 320x260", () => {
    renderDropdown(() => {}, true);
    withMockedPanelGeometry(
      {
        viewportWidth: 320,
        viewportHeight: 260,
        wrapLeft: 16,
        wrapTop: 100,
        panelWidth: 288,
        panelHeight: 455,
        searchHeight: 62,
        footerHeight: 61,
      },
      () => {
        fireEvent.click(screen.getByRole("button", { name: /Sort/ }));
        const panel = screen.getByRole("group", { name: "Sort" });
        // 260 - 32 = 228px; top clamps to 16px (16 - wrapTop 100).
        expect(panel.style.maxHeight).toBe("228px");
        expect(panel.style.top).toBe("-84px");
        expect(panel.style.bottom).toBe("");
      },
    );
  });

  it("clamps a short natural panel to the bottom gutter instead of clipping its footer", () => {
    renderDropdown(() => {}, true);
    withMockedPanelGeometry(
      {
        viewportWidth: 568,
        viewportHeight: 320,
        wrapLeft: 33,
        wrapTop: 140,
        panelWidth: 340,
        panelHeight: 176,
        searchHeight: 62,
        footerHeight: 61,
      },
      () => {
        fireEvent.click(screen.getByRole("button", { name: /Sort/ }));
        const panel = screen.getByRole("group", { name: "Sort" });
        // Sides are 118/116px (< 183px chrome+options): viewport-fit keeps the
        // full 176px natural height and top clamps to 320 - 16 - 176 = 128px.
        expect(panel.style.maxHeight).toBe("176px");
        expect(panel.style.top).toBe("-12px");
        expect(panel.style.bottom).toBe("");
      },
    );
  });

  it("keeps using the chosen side when it clears chrome and an options row", () => {
    renderDropdown(() => {}, true);
    withMockedPanelGeometry(
      {
        viewportWidth: 320,
        viewportHeight: 480,
        wrapLeft: 16,
        wrapTop: 220,
        panelWidth: 288,
        panelHeight: 455,
        searchHeight: 62,
        footerHeight: 61,
      },
      (geometry) => {
        fireEvent.click(screen.getByRole("button", { name: /Sort/ }));
        const panel = screen.getByRole("group", { name: "Sort" });
        // Below 480 - 16 - 258 - 8 = 198px clears 123 + 60 = 183px.
        expect(panel.style.maxHeight).toBe("198px");
        expect(panel.style.top).toBe("46px");
        expect(panel.style.bottom).toBe("");

        geometry.viewportHeight = 300;
        fireEvent(window, new Event("resize"));
        // Sides now 18px / 196px: above clears 183px, so it flips above.
        expect(panel.style.maxHeight).toBe("196px");
        expect(panel.style.top).toBe("auto");
        expect(panel.style.bottom).toBe("46px");
      },
    );
  });
});

describe("ConsoleFilterDropdown: open, apply and dismiss", () => {
  it("applies the picked option and closes the panel", () => {
    let applied = "";
    renderDropdown((value) => {
      applied = value;
    });
    const trigger = screen.getByRole("button", { name: /Sort/ });
    fireEvent.click(trigger);
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    fireEvent.click(screen.getByRole("button", { name: /Name \(Z to A\)/ }));
    fireEvent.click(screen.getByRole("button", { name: "Apply" }));
    expect(applied).toBe("name_za");
    expect(screen.queryByRole("group", { name: "Sort" })).toBeNull();
    expect(trigger).toHaveAttribute("aria-expanded", "false");
  });

  it("closes on Escape without applying a pending pick", () => {
    let applied = "";
    renderDropdown((value) => {
      applied = value;
    });
    const trigger = screen.getByRole("button", { name: /Sort/ });
    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole("button", { name: /Name \(Z to A\)/ }));
    fireEvent.keyDown(screen.getByRole("group", { name: "Sort" }), { key: "Escape" });
    expect(screen.queryByRole("group", { name: "Sort" })).toBeNull();
    expect(applied).toBe("");

    fireEvent.click(trigger);
    const panel = screen.getByRole("group", { name: "Sort" });
    expect(
      within(panel).getByRole("button", { name: "Newest Added" }).getAttribute("aria-pressed"),
    ).toBe("true");
  });

  it("closes when the outside backdrop is clicked", () => {
    renderDropdown();
    const trigger = screen.getByRole("button", { name: /Sort/ });
    fireEvent.click(trigger);
    const wrap = trigger.parentElement as HTMLElement;
    const backdrop = wrap.querySelector(':scope > span[aria-hidden="true"]') as HTMLElement;
    expect(backdrop).not.toBeNull();
    expect(backdrop.getAttribute("aria-hidden")).toBe("true");
    fireEvent.click(backdrop);
    expect(screen.queryByRole("group", { name: "Sort" })).toBeNull();
  });
});

describe("ConsoleFilterDropdown: keyboard and focus return", () => {
  it("restores focus to the trigger on Escape and Apply, and closes on backdrop click", () => {
    let applied = "";
    renderDropdown((value) => {
      applied = value;
    });
    const trigger = screen.getByRole("button", { name: /Sort/ });
    fireEvent.click(trigger);
    const panel = screen.getByRole("group", { name: "Sort" });
    fireEvent.keyDown(panel, { key: "Escape" });
    expect(screen.queryByRole("group", { name: "Sort" })).toBeNull();
    expect(document.activeElement).toBe(trigger);

    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole("button", { name: /Name \(Z to A\)/ }));
    fireEvent.click(screen.getByRole("button", { name: "Apply" }));
    expect(applied).toBe("name_za");
    expect(screen.queryByRole("group", { name: "Sort" })).toBeNull();
    expect(document.activeElement).toBe(trigger);

    fireEvent.click(trigger);
    const wrap = trigger.parentElement as HTMLElement;
    const backdrop = wrap.querySelector(':scope > span[aria-hidden="true"]') as HTMLElement;
    fireEvent.click(backdrop);
    expect(screen.queryByRole("group", { name: "Sort" })).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it("closes when focus tabs out to another control without stealing focus", () => {
    render(
      <>
        <button type="button">Before</button>
        <ConsoleFilterDropdown
          label="Sort"
          valueLabel="Newest Added"
          value="created_new"
          defaultValue="created_new"
          options={OPTIONS}
          apply={() => {}}
          showSearch={false}
        />
        <button type="button">After</button>
      </>,
    );
    const trigger = screen.getByRole("button", { name: /Sort/ });
    fireEvent.click(trigger);
    expect(screen.getByRole("group", { name: "Sort" })).toBeInTheDocument();
    const after = screen.getByRole("button", { name: "After" });
    after.focus();
    fireEvent.blur(trigger, { relatedTarget: after });
    expect(screen.queryByRole("group", { name: "Sort" })).toBeNull();
    expect(document.activeElement).toBe(after);
  });
});
