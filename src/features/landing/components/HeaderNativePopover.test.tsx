import { afterEach, describe, expect, it } from "bun:test";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { Header } from "./Header";

const originalMatchMedia = window.matchMedia;

afterEach(() => {
  cleanup();
  window.matchMedia = originalMatchMedia;
  document.documentElement.style.removeProperty("--header-h");
  delete document.documentElement.dataset.popoverMode;
  restoreNativePopover();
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

type PopoverProto = HTMLElement & {
  popover?: string;
  showPopover?: () => void;
  hidePopover?: () => void;
  togglePopover?: () => void;
};
type SavedDescriptors = {
  popover?: PropertyDescriptor;
  show?: PropertyDescriptor;
  hide?: PropertyDescriptor;
  toggle?: PropertyDescriptor;
};
let savedDescriptors: SavedDescriptors | null = null;
let hidePopoverCalls = 0;

function nativeToggleEvent(state: "open" | "closed"): Event {
  const event = new Event("toggle");
  Object.defineProperty(event, "newState", { value: state });
  return event;
}

function installNativePopover(): void {
  const proto = HTMLElement.prototype as PopoverProto;
  savedDescriptors = {
    popover: Object.getOwnPropertyDescriptor(proto, "popover"),
    show: Object.getOwnPropertyDescriptor(proto, "showPopover"),
    hide: Object.getOwnPropertyDescriptor(proto, "hidePopover"),
    toggle: Object.getOwnPropertyDescriptor(proto, "togglePopover"),
  };
  if (!savedDescriptors.popover) {
    Object.defineProperty(proto, "popover", {
      configurable: true,
      get(this: HTMLElement) {
        return this.getAttribute("popover");
      },
      set(this: HTMLElement, value: string | null) {
        if (value === null) this.removeAttribute("popover");
        else this.setAttribute("popover", value);
      },
    });
  }
  Object.defineProperty(proto, "showPopover", {
    configurable: true,
    value(this: HTMLElement) {
      this.dispatchEvent(nativeToggleEvent("open"));
    },
  });
  Object.defineProperty(proto, "hidePopover", {
    configurable: true,
    value(this: HTMLElement) {
      hidePopoverCalls += 1;
      this.dispatchEvent(nativeToggleEvent("closed"));
    },
  });
  Object.defineProperty(proto, "togglePopover", {
    configurable: true,
    value(this: HTMLElement) {
      this.dispatchEvent(nativeToggleEvent("open"));
    },
  });
  hidePopoverCalls = 0;
}

function restoreNativePopover(): void {
  if (!savedDescriptors) return;
  const proto = HTMLElement.prototype as unknown as Record<string, unknown>;
  for (const [key, descriptor] of [
    ["popover", savedDescriptors.popover],
    ["showPopover", savedDescriptors.show],
    ["hidePopover", savedDescriptors.hide],
    ["togglePopover", savedDescriptors.toggle],
  ] as const) {
    if (descriptor) Object.defineProperty(proto, key, descriptor);
    else delete proto[key];
  }
  savedDescriptors = null;
  hidePopoverCalls = 0;
}

describe("Header menu native popover path", () => {
  it("keeps popover attributes, closes on link click and removes inert via toggle events", () => {
    installNativePopover();
    const { button, sheet, main } = renderWithBackground();

    expect(button).toHaveAttribute("popovertarget", "primary-menu");
    expect(sheet).toHaveAttribute("popover", "auto");
    expect(document.documentElement.dataset.popoverMode).toBe("native");

    act(() => {
      sheet.dispatchEvent(nativeToggleEvent("open"));
    });
    expect(button).toHaveAttribute("aria-expanded", "true");
    expect(button).toHaveAttribute("aria-label", "Close menu");
    expect(main).toHaveAttribute("inert");

    const whatsapp = within(sheet).getByRole("link", { name: "WhatsApp (opens in a new tab)" });
    const prevent = (event: Event) => event.preventDefault();
    whatsapp.addEventListener("click", prevent, { once: true });
    fireEvent.click(whatsapp);

    expect(hidePopoverCalls).toBe(1);
    expect(document.activeElement).toBe(button);
    expect(sheet.hasAttribute("data-open")).toBe(false);
    expect(button).toHaveAttribute("aria-expanded", "false");
    expect(main).not.toHaveAttribute("inert");
  });

  it("falls back when popover exists but a required Popover method is missing", () => {
    installNativePopover();
    delete (HTMLElement.prototype as unknown as Record<string, unknown>).togglePopover;
    const { button, sheet } = renderWithBackground();

    expect(document.documentElement.dataset.popoverMode).toBe("fallback");
    expect(button).not.toHaveAttribute("popovertarget");
    expect(sheet).not.toHaveAttribute("popover");
  });

  it("closes focus-leave and breakpoint resize through hidePopover without stealing focus", () => {
    let listener: ((event: MediaQueryListEvent) => void) | null = null;
    window.matchMedia = ((query: string) => ({
      matches: false,
      media: query,
      addEventListener: (_type: string, next: (event: MediaQueryListEvent) => void) => {
        listener = next;
      },
      removeEventListener: () => {},
    })) as unknown as typeof window.matchMedia;
    installNativePopover();
    const { button, sheet, main, logo } = renderWithBackground();

    act(() => {
      sheet.dispatchEvent(nativeToggleEvent("open"));
    });
    const features = within(sheet).getByRole("link", { name: "Features" });
    features.focus();
    act(() => {
      logo.focus();
    });
    expect(hidePopoverCalls).toBe(1);
    expect(document.activeElement).toBe(logo);
    expect(sheet).not.toHaveAttribute("data-open");
    expect(button).toHaveAttribute("aria-expanded", "false");
    expect(main).not.toHaveAttribute("inert");

    act(() => {
      sheet.dispatchEvent(nativeToggleEvent("open"));
    });
    expect(button).toHaveAttribute("aria-expanded", "true");
    act(() => {
      listener?.({ matches: true } as MediaQueryListEvent);
    });
    expect(hidePopoverCalls).toBe(2);
    expect(button).toHaveAttribute("aria-expanded", "false");
    expect(main).not.toHaveAttribute("inert");
    expect(document.activeElement).toBe(logo);
  });
});
