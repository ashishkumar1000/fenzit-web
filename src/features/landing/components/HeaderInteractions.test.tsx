import { afterEach, describe, expect, it } from "bun:test";
import { StrictMode } from "react";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { Header } from "./Header";

const originalMatchMedia = window.matchMedia;
const originalResizeObserver = globalThis.ResizeObserver;

afterEach(() => {
  cleanup();
  window.matchMedia = originalMatchMedia;
  globalThis.ResizeObserver = originalResizeObserver;
  document.documentElement.style.removeProperty("--header-h");
  delete document.documentElement.dataset.popoverMode;
});

function renderWithBackground(path = "/") {
  render(
    <MemoryRouter initialEntries={[path]}>
      <a href="#main">Skip to main content</a>
      <Header />
      <main id="main" tabIndex={-1}>
        Page
      </main>
      <footer>Footer</footer>
    </MemoryRouter>,
  );
  const button = screen.getByRole("button", { name: "Menu" });
  const sheet = document.getElementById("primary-menu") as HTMLDivElement;
  const main = document.querySelector("main") as HTMLElement;
  const footer = document.querySelector("footer") as HTMLElement;
  const logo = screen.getByRole("link", { name: "Fenzit" });
  return { button, sheet, main, footer, logo };
}

function openFallback(button: HTMLElement) {
  fireEvent.click(button);
}

describe("Header menu fallback disclosure", () => {
  it("opens and closes from the menu button, toggling attrs and background inert", () => {
    const { button, sheet, main, footer, logo } = renderWithBackground();
    const skip = screen.getByRole("link", { name: "Skip to main content" });

    openFallback(button);
    expect(button).toHaveAttribute("aria-expanded", "true");
    expect(button).toHaveAttribute("aria-label", "Close menu");
    expect(sheet).toHaveAttribute("data-open", "true");
    expect(main).toHaveAttribute("inert");
    expect(footer).toHaveAttribute("inert");
    expect(skip).toHaveAttribute("inert");
    expect(logo).not.toHaveAttribute("inert");

    fireEvent.click(button);
    expect(button).toHaveAttribute("aria-expanded", "false");
    expect(button).toHaveAttribute("aria-label", "Menu");
    expect(sheet).not.toHaveAttribute("data-open");
    expect(main).not.toHaveAttribute("inert");
    expect(footer).not.toHaveAttribute("inert");
    expect(skip).not.toHaveAttribute("inert");
  });

  it("closes on Escape and returns focus to the menu button", () => {
    const { button, sheet, main } = renderWithBackground();
    openFallback(button);
    const features = within(sheet).getByRole("link", { name: "Features" });
    features.focus();

    fireEvent.keyDown(document, { key: "Escape" });

    expect(sheet).not.toHaveAttribute("data-open");
    expect(button).toHaveAttribute("aria-expanded", "false");
    expect(main).not.toHaveAttribute("inert");
    expect(document.activeElement).toBe(button);
  });

  it("closes on an outside pointerdown and keeps the menu button focused", () => {
    const { button, sheet, main } = renderWithBackground();
    openFallback(button);

    fireEvent.pointerDown(main);

    expect(sheet).not.toHaveAttribute("data-open");
    expect(button).toHaveAttribute("aria-expanded", "false");
    expect(main).not.toHaveAttribute("inert");
    expect(document.activeElement).toBe(button);
  });

  it("closes when focus leaves the sheet without stealing the next focus", () => {
    const { button, sheet, main, logo } = renderWithBackground();
    openFallback(button);
    const features = within(sheet).getByRole("link", { name: "Features" });
    features.focus();
    expect(document.activeElement).toBe(features);

    act(() => {
      logo.focus();
    });

    expect(document.activeElement).toBe(logo);
    expect(sheet).not.toHaveAttribute("data-open");
    expect(button).toHaveAttribute("aria-expanded", "false");
    expect(main).not.toHaveAttribute("inert");
  });

  it("stays open when focus leaves for browser chrome / window blur without entering another control", () => {
    const { button, sheet } = renderWithBackground();
    openFallback(button);
    const features = within(sheet).getByRole("link", { name: "Features" });
    features.focus();

    fireEvent.focusOut(features, { relatedTarget: null });
    act(() => {
      window.dispatchEvent(new Event("blur"));
    });

    expect(sheet).toHaveAttribute("data-open", "true");
    expect(button).toHaveAttribute("aria-expanded", "true");
  });

  it("closes and focuses the button for every link target inside the sheet root", () => {
    const { button, sheet, main } = renderWithBackground();
    const targets = [
      within(sheet).getByRole("link", { name: "Features" }),
      within(sheet).getByRole("link", { name: "Start free" }),
      within(sheet).getByRole("link", { name: "WhatsApp (opens in a new tab)" }),
      within(sheet).getByRole("link", { name: "Call" }),
    ];
    for (const target of targets) {
      openFallback(button);
      expect(sheet).toHaveAttribute("data-open", "true");
      const prevent = (event: Event) => event.preventDefault();
      target.addEventListener("click", prevent, { once: true });
      fireEvent.click(target);
      expect(sheet).not.toHaveAttribute("data-open");
      expect(button).toHaveAttribute("aria-expanded", "false");
      expect(main).not.toHaveAttribute("inert");
      expect(document.activeElement).toBe(button);
    }
  });

  it("closes an open sheet when the viewport crosses the desktop breakpoint without focusing the button", () => {
    let listener: ((event: MediaQueryListEvent) => void) | null = null;
    window.matchMedia = ((query: string) => ({
      matches: false,
      media: query,
      addEventListener: (_type: string, next: (event: MediaQueryListEvent) => void) => {
        listener = next;
      },
      removeEventListener: () => {},
    })) as unknown as typeof window.matchMedia;
    const { button, sheet, main } = renderWithBackground();
    openFallback(button);
    const features = within(sheet).getByRole("link", { name: "Features" });
    features.focus();

    act(() => {
      listener?.({ matches: true } as MediaQueryListEvent);
    });

    expect(sheet).not.toHaveAttribute("data-open");
    expect(button).toHaveAttribute("aria-expanded", "false");
    expect(main).not.toHaveAttribute("inert");
    expect(document.activeElement).not.toBe(button);
  });

  it("keeps the popover mode marker and fallback wiring after StrictMode remount", () => {
    render(
      <StrictMode>
        <MemoryRouter>
          <Header />
        </MemoryRouter>
      </StrictMode>,
    );
    expect(document.documentElement.dataset.popoverMode).toBe("fallback");
    const button = screen.getByRole("button", { name: "Menu" });
    expect(button).not.toHaveAttribute("popovertarget");
    fireEvent.click(button);
    expect(button).toHaveAttribute("aria-expanded", "true");
    expect(document.getElementById("primary-menu")).toHaveAttribute("data-open", "true");
  });

  it("publishes --header-h via ResizeObserver only, skips unchanged writes and cleans up on unmount", () => {
    let observed: Element | null = null;
    let callback: (() => void) | null = null;
    let disconnected = false;
    class FakeResizeObserver {
      constructor(next: () => void) {
        callback = next;
      }
      observe(target: Element) {
        observed = target;
      }
      disconnect() {
        disconnected = true;
      }
    }
    globalThis.ResizeObserver = FakeResizeObserver as unknown as typeof ResizeObserver;
    const rootStyle = document.documentElement.style;
    const originalSetProperty = rootStyle.setProperty.bind(rootStyle);
    let writes = 0;
    rootStyle.setProperty = ((...args: Parameters<typeof originalSetProperty>) => {
      writes += 1;
      return originalSetProperty(...args);
    }) as typeof rootStyle.setProperty;
    const extraMain = document.createElement("main");
    extraMain.id = "main";
    const extraFooter = document.createElement("footer");
    document.body.append(extraMain, extraFooter);
    try {
      const { unmount } = render(
        <MemoryRouter>
          <Header />
        </MemoryRouter>,
      );
      const header = document.querySelector("header") as HTMLElement;
      expect(observed as Element | null).toBe(header);
      let height = 109.8;
      header.getBoundingClientRect = () =>
        ({ height, top: 0, bottom: height, left: 0, right: 390, width: 390 }) as DOMRect;
      act(() => {
        callback?.();
      });
      expect(rootStyle.getPropertyValue("--header-h")).toBe("109.80px");
      expect(writes).toBe(1);
      act(() => {
        callback?.();
      });
      expect(writes).toBe(1);
      height = 101.2;
      act(() => {
        window.dispatchEvent(new Event("resize"));
      });
      expect(rootStyle.getPropertyValue("--header-h")).toBe("109.80px");
      act(() => {
        callback?.();
      });
      expect(rootStyle.getPropertyValue("--header-h")).toBe("101.20px");
      expect(writes).toBe(2);

      const button = screen.getByRole("button", { name: "Menu" });
      openFallback(button);
      expect(extraMain).toHaveAttribute("inert");
      expect(extraFooter).toHaveAttribute("inert");

      unmount();
      expect(disconnected).toBe(true);
      expect(extraMain).not.toHaveAttribute("inert");
      expect(extraFooter).not.toHaveAttribute("inert");
      expect(rootStyle.getPropertyValue("--header-h")).toBe("");
    } finally {
      rootStyle.setProperty = originalSetProperty;
      extraMain.remove();
      extraFooter.remove();
    }
  });

  it("falls back to a window resize listener when ResizeObserver is unavailable", () => {
    globalThis.ResizeObserver = undefined as unknown as typeof ResizeObserver;
    const { unmount } = render(
      <MemoryRouter>
        <Header />
      </MemoryRouter>,
    );
    const header = document.querySelector("header") as HTMLElement;
    header.getBoundingClientRect = () =>
      ({ height: 83.4, top: 0, bottom: 83.4, left: 0, right: 390, width: 390 }) as DOMRect;
    act(() => {
      window.dispatchEvent(new Event("resize"));
    });
    expect(document.documentElement.style.getPropertyValue("--header-h")).toBe("83.40px");
    unmount();
    act(() => {
      window.dispatchEvent(new Event("resize"));
    });
    expect(document.documentElement.style.getPropertyValue("--header-h")).toBe("");
  });
});
