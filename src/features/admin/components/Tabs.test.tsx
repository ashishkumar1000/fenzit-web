import { afterEach, describe, expect, it } from "bun:test";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { ConfigTabs } from "../config/ConfigTabs";
import { ruleDeclarations } from "../../../testing/cssRules";
import { readCssModule } from "../../../testing/cssSource";
import { Tabs } from "./Tabs";

afterEach(cleanup);

const TABS = [
  { value: "components", label: "Components" },
  { value: "runs", label: "Runs" },
  { value: "audit", label: "History" },
];

function box(left: number, right: number): DOMRect {
  return {
    left,
    right,
    top: 0,
    bottom: 40,
    width: right - left,
    height: 40,
    x: left,
    y: 0,
    toJSON: () => ({}),
  } as DOMRect;
}

function withRects(
  navBox: DOMRect,
  tabFor: (element: Element) => DOMRect | null,
  run: () => void,
): void {
  const original = Element.prototype.getBoundingClientRect;
  Element.prototype.getBoundingClientRect = function (this: Element) {
    if (this.tagName === "NAV") return navBox;
    if (this.tagName === "A") return tabFor(this) ?? original.call(this);
    return original.call(this);
  };
  try {
    run();
  } finally {
    Element.prototype.getBoundingClientRect = original;
  }
}

describe("Tabs: page navigation semantics", () => {
  it("is a named navigation of links with the active page marked", () => {
    render(
      <MemoryRouter initialEntries={["/admin/company/payroll?tab=audit"]}>
        <Tabs basePath="/admin/company/payroll" tabs={TABS} current="audit" />
      </MemoryRouter>,
    );
    const nav = screen.getByRole("navigation", { name: "Page sections" });
    expect(nav).toBeInTheDocument();
    // Page sections are real addresses, so they are links in navigation — not
    // ARIA tabs controlling panels.
    expect(screen.queryByRole("tablist")).toBeNull();
    expect(screen.getAllByRole("link")).toHaveLength(3);
    const active = screen.getByRole("link", { name: "History" });
    expect(active).toHaveAttribute("aria-current", "page");
    expect(active).toHaveAttribute("href", "/admin/company/payroll?tab=audit");
    expect(screen.getByRole("link", { name: "Components" })).not.toHaveAttribute("aria-current");
    expect(screen.getByRole("link", { name: "Components" })).toHaveAttribute(
      "href",
      "/admin/company/payroll",
    );
  });

  it("carries other params into the tab links only when asked", () => {
    render(
      <MemoryRouter initialEntries={["/admin/company/customers?q=asha&tab=import"]}>
        <Tabs
          basePath="/admin/company/customers"
          tabs={[
            { value: "customers", label: "All Customers" },
            { value: "import", label: "Bulk Import" },
          ]}
          current="import"
          preserveSearch
        />
      </MemoryRouter>,
    );
    expect(screen.getByRole("link", { name: "All Customers" })).toHaveAttribute(
      "href",
      "/admin/company/customers?q=asha",
    );
    expect(screen.getByRole("link", { name: "Bulk Import" })).toHaveAttribute(
      "href",
      "/admin/company/customers?q=asha&tab=import",
    );
  });
});

describe("Tabs: the active tab is brought into the strip", () => {
  it("scrolls an off-screen active tab into view on mount", () => {
    withRects(
      box(0, 328),
      (element) => (element.getAttribute("aria-current") === "page" ? box(603, 677) : null),
      () => {
        render(
          <MemoryRouter initialEntries={["/admin/company/payroll?tab=audit"]}>
            <Tabs basePath="/admin/company/payroll" tabs={TABS} current="audit" />
          </MemoryRouter>,
        );
        const nav = screen.getByRole("navigation", { name: "Page sections" });
        expect(nav.scrollLeft).toBeGreaterThan(0);
        // The active tab's right edge plus the breathing gap sits at the
        // strip's right edge, not merely touching it.
        expect(nav.scrollLeft).toBe(677 - 328 + 8);
      },
    );
  });

  it("scrolls the newly active tab into view when the active tab changes", () => {
    withRects(
      box(0, 328),
      (element) => (element.textContent === "History" ? box(603, 677) : box(0, 60)),
      () => {
        const { rerender } = render(
          <MemoryRouter initialEntries={["/admin/company/payroll"]}>
            <Tabs basePath="/admin/company/payroll" tabs={TABS} current="components" />
          </MemoryRouter>,
        );
        const nav = screen.getByRole("navigation", { name: "Page sections" });
        expect(nav.scrollLeft).toBe(0);
        rerender(
          <MemoryRouter initialEntries={["/admin/company/payroll"]}>
            <Tabs basePath="/admin/company/payroll" tabs={TABS} current="audit" />
          </MemoryRouter>,
        );
        expect(nav.scrollLeft).toBe(677 - 328 + 8);
      },
    );
  });

  it("keeps the active tab clear of a 32px edge fade by using scroll-padding-inline", () => {
    const { rerender } = render(
      <MemoryRouter initialEntries={["/admin/company/payroll"]}>
        <Tabs basePath="/admin/company/payroll" tabs={TABS} current="components" />
      </MemoryRouter>,
    );
    const nav = screen.getByRole("navigation", { name: "Page sections" });
    nav.style.setProperty("scroll-padding-inline", "32px");
    withRects(
      box(0, 328),
      (element) => (element.getAttribute("aria-current") === "page" ? box(603, 677) : null),
      () => {
        rerender(
          <MemoryRouter initialEntries={["/admin/company/payroll"]}>
            <Tabs basePath="/admin/company/payroll" tabs={TABS} current="audit" />
          </MemoryRouter>,
        );
        // 32px inside the right edge, not the 8px default — the active tab
        // ends where the fade band begins instead of sitting inside it.
        expect(nav.scrollLeft).toBe(677 - 328 + 32);
      },
    );
    nav.scrollLeft = 300;
    withRects(
      box(0, 328),
      (element) => (element.textContent === "History" ? box(-40, 20) : null),
      () => {
        fireEvent.focus(screen.getByRole("link", { name: "History" }));
        expect(nav.scrollLeft).toBe(300 - (40 + 32));
      },
    );
  });

  it("uses both values of a two-value scroll-padding-inline shorthand", () => {
    const { rerender } = render(
      <MemoryRouter initialEntries={["/admin/company/payroll"]}>
        <Tabs basePath="/admin/company/payroll" tabs={TABS} current="components" />
      </MemoryRouter>,
    );
    const nav = screen.getByRole("navigation", { name: "Page sections" });
    nav.style.setProperty("scroll-padding-inline", "12px 24px");
    withRects(
      box(0, 328),
      (element) => (element.getAttribute("aria-current") === "page" ? box(603, 677) : null),
      () => {
        rerender(
          <MemoryRouter initialEntries={["/admin/company/payroll"]}>
            <Tabs basePath="/admin/company/payroll" tabs={TABS} current="audit" />
          </MemoryRouter>,
        );
        expect(nav.scrollLeft).toBe(677 - 328 + 24);
      },
    );
    nav.scrollLeft = 300;
    withRects(
      box(0, 328),
      (element) => (element.textContent === "History" ? box(-40, 20) : null),
      () => {
        fireEvent.focus(screen.getByRole("link", { name: "History" }));
        expect(nav.scrollLeft).toBe(300 - (40 + 12));
      },
    );
  });

  it("reads logical scroll-padding-inline longhands start and end independently", () => {
    const { rerender } = render(
      <MemoryRouter initialEntries={["/admin/company/payroll"]}>
        <Tabs basePath="/admin/company/payroll" tabs={TABS} current="components" />
      </MemoryRouter>,
    );
    const nav = screen.getByRole("navigation", { name: "Page sections" });
    nav.style.setProperty("scroll-padding-inline-start", "14px");
    nav.style.setProperty("scroll-padding-inline-end", "26px");
    withRects(
      box(0, 328),
      (element) => (element.getAttribute("aria-current") === "page" ? box(603, 677) : null),
      () => {
        rerender(
          <MemoryRouter initialEntries={["/admin/company/payroll"]}>
            <Tabs basePath="/admin/company/payroll" tabs={TABS} current="audit" />
          </MemoryRouter>,
        );
        expect(nav.scrollLeft).toBe(677 - 328 + 26);
      },
    );
    nav.scrollLeft = 300;
    withRects(
      box(0, 328),
      (element) => (element.textContent === "History" ? box(-40, 20) : null),
      () => {
        fireEvent.focus(screen.getByRole("link", { name: "History" }));
        expect(nav.scrollLeft).toBe(300 - (40 + 14));
      },
    );
  });

  it("rounds fractional scroll distances up so the tab clears the fade band", () => {
    withRects(
      box(0, 328),
      (element) => (element.getAttribute("aria-current") === "page" ? box(277.4, 351.6) : null),
      () => {
        render(
          <MemoryRouter initialEntries={["/admin/company/payroll?tab=audit"]}>
            <Tabs basePath="/admin/company/payroll" tabs={TABS} current="audit" />
          </MemoryRouter>,
        );
        const nav = screen.getByRole("navigation", { name: "Page sections" });
        expect(nav.scrollLeft).toBe(Math.ceil(351.6 - 328 + 8));
        expect(Number.isInteger(nav.scrollLeft)).toBe(true);
      },
    );
  });

  it("rounds a fractional left focus distance up before subtracting it", () => {
    withRects(
      box(0, 328),
      (element) => (element.textContent === "History" ? box(-40.4, 19.6) : box(0, 60)),
      () => {
        render(
          <MemoryRouter initialEntries={["/admin/company/payroll"]}>
            <Tabs basePath="/admin/company/payroll" tabs={TABS} current="components" />
          </MemoryRouter>,
        );
        const nav = screen.getByRole("navigation", { name: "Page sections" });
        nav.scrollLeft = 300;
        fireEvent.focus(screen.getByRole("link", { name: "History" }));
        expect(nav.scrollLeft).toBe(300 - Math.ceil(40.4 + 8));
        expect(Number.isInteger(nav.scrollLeft)).toBe(true);
      },
    );
  });

  it("applies scroll-padding-inline to the initial mount reveal", () => {
    const original = globalThis.getComputedStyle;
    globalThis.getComputedStyle = ((element: Element, ...args: unknown[]) => {
      if (element.tagName === "NAV") {
        return {
          scrollPaddingInline: "32px",
          scrollPaddingLeft: "",
          scrollPaddingRight: "",
          scrollPaddingInlineStart: "",
          scrollPaddingInlineEnd: "",
          getPropertyValue: () => "",
        } as unknown as CSSStyleDeclaration;
      }
      return original.call(globalThis, element, ...(args as [string | null | undefined]));
    }) as typeof getComputedStyle;
    try {
      withRects(
        box(0, 328),
        (element) => (element.getAttribute("aria-current") === "page" ? box(603, 677) : null),
        () => {
          render(
            <MemoryRouter initialEntries={["/admin/company/payroll?tab=audit"]}>
              <Tabs basePath="/admin/company/payroll" tabs={TABS} current="audit" />
            </MemoryRouter>,
          );
          const nav = screen.getByRole("navigation", { name: "Page sections" });
          expect(nav.scrollLeft).toBe(677 - 328 + 32);
        },
      );
    } finally {
      globalThis.getComputedStyle = original;
    }
  });

  it("falls back to --tabs-fade-size when no scroll padding is set", () => {
    render(
      <MemoryRouter initialEntries={["/admin/company/payroll"]}>
        <Tabs basePath="/admin/company/payroll" tabs={TABS} current="components" />
      </MemoryRouter>,
    );
    const nav = screen.getByRole("navigation", { name: "Page sections" });
    const original = globalThis.getComputedStyle;
    globalThis.getComputedStyle = ((element: Element, ...args: unknown[]) => {
      if (element.tagName === "NAV") {
        return {
          scrollPaddingInline: "",
          scrollPaddingLeft: "",
          scrollPaddingRight: "",
          scrollPaddingInlineStart: "",
          scrollPaddingInlineEnd: "",
          getPropertyValue: (name: string) => (name === "--tabs-fade-size" ? "24px" : ""),
        } as unknown as CSSStyleDeclaration;
      }
      return original.call(globalThis, element, ...(args as [string | null | undefined]));
    }) as typeof getComputedStyle;
    try {
      withRects(
        box(0, 328),
        (element) => (element.textContent === "History" ? box(400, 460) : box(0, 60)),
        () => {
          fireEvent.focus(screen.getByRole("link", { name: "History" }));
          expect(nav.scrollLeft).toBe(460 - 328 + 24);
        },
      );
      nav.scrollLeft = 300;
      withRects(
        box(0, 328),
        (element) => (element.textContent === "History" ? box(-40, 20) : null),
        () => {
          fireEvent.focus(screen.getByRole("link", { name: "History" }));
          expect(nav.scrollLeft).toBe(300 - (40 + 24));
        },
      );
    } finally {
      globalThis.getComputedStyle = original;
    }
  });

  it("scrolls back left when a focused tab sits before the visible start", () => {
    withRects(
      box(0, 328),
      (element) => (element.textContent === "History" ? box(-40, 20) : box(0, 60)),
      () => {
        render(
          <MemoryRouter initialEntries={["/admin/company/payroll"]}>
            <Tabs basePath="/admin/company/payroll" tabs={TABS} current="components" />
          </MemoryRouter>,
        );
        const nav = screen.getByRole("navigation", { name: "Page sections" });
        nav.scrollLeft = 200;
        fireEvent.focus(screen.getByRole("link", { name: "History" }));
        expect(nav.scrollLeft).toBe(152);
      },
    );
  });

  it("keeps a keyboard-focused off-screen tab visible", () => {
    withRects(
      box(0, 328),
      (element) => (element.textContent === "History" ? box(400, 460) : box(0, 60)),
      () => {
        render(
          <MemoryRouter initialEntries={["/admin/company/payroll"]}>
            <Tabs basePath="/admin/company/payroll" tabs={TABS} current="components" />
          </MemoryRouter>,
        );
        const nav = screen.getByRole("navigation", { name: "Page sections" });
        fireEvent.focus(screen.getByRole("link", { name: "History" }));
        expect(nav.scrollLeft).toBe(460 - 328 + 8);
      },
    );
  });

  it("does not move when the tab is already fully visible or has no layout", () => {
    render(
      <MemoryRouter initialEntries={["/admin/company/payroll"]}>
        <Tabs basePath="/admin/company/payroll" tabs={TABS} current="components" />
      </MemoryRouter>,
    );
    const nav = screen.getByRole("navigation", { name: "Page sections" });
    expect(nav.scrollLeft).toBe(0);
    withRects(
      box(0, 328),
      (element) => (element.textContent === "Runs" ? box(40, 120) : null),
      () => {
        fireEvent.focus(screen.getByRole("link", { name: "Runs" }));
        expect(nav.scrollLeft).toBe(0);
      },
    );
  });
});

describe("ConfigTabs: same reveal inside its own strip", () => {
  it("scrolls the active config tab into view using the shared helper", () => {
    withRects(
      box(0, 360),
      (element) => (element.getAttribute("aria-current") === "page" ? box(420, 515) : null),
      () => {
        render(
          <MemoryRouter initialEntries={["/admin/config?tab=support"]}>
            <ConfigTabs current="support" />
          </MemoryRouter>,
        );
        const nav = screen.getByRole("navigation", { name: "App settings sections" });
        expect(nav.querySelector('[aria-current="page"]')?.textContent).toContain("Support");
        expect(nav.scrollLeft).toBeGreaterThan(0);
      },
    );
  });
});

describe("Tabs: strip stylesheet contract", () => {
  const css = readCssModule(import.meta.dir, "Tabs.module.css");

  it("contains its own horizontal scrolling and pads by the tab fade band", () => {
    const bar = ruleDeclarations(css, ".bar");
    expect(bar).toMatchObject({
      "min-width": "0",
      "max-width": "100%",
      "overflow-x": "auto",
      "overscroll-behavior-x": "contain",
      "scroll-padding-inline": "var(--tabs-fade-size)",
    });
  });

  it("flips the fade direction for right-to-left strips", () => {
    const rtl = ruleDeclarations(css, ".bar:dir(rtl)");
    expect(rtl).toMatchObject({
      "--tabs-fade-dir": "left",
      "--tabs-fade-start-pos": "100%",
      "--tabs-fade-end-pos": "0",
    });
  });
});
