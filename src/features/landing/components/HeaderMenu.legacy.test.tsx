import { afterEach, describe, expect, it } from "bun:test";
import { cleanup, render } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { Header } from "./Header";

// Older engines expose MediaQueryList addListener/removeListener instead of
// addEventListener/removeEventListener. The menu still watches the desktop
// breakpoint and unregisters its listener on unmount.

const originalMatchMedia = window.matchMedia;

afterEach(() => {
  cleanup();
  window.matchMedia = originalMatchMedia;
  delete document.documentElement.dataset.popoverMode;
});

describe("Header menu: legacy MediaQueryList listeners", () => {
  it("registers the legacy breakpoint listener and removes it on unmount", () => {
    let added = 0;
    let removed = 0;
    window.matchMedia = ((query: string) =>
      ({
        matches: false,
        media: query,
        addListener: () => {
          added += 1;
        },
        removeListener: () => {
          removed += 1;
        },
        addEventListener: undefined,
        removeEventListener: undefined,
      }) as unknown as MediaQueryList) as unknown as typeof window.matchMedia;

    const { unmount } = render(
      <MemoryRouter>
        <Header />
      </MemoryRouter>,
    );
    expect(added).toBe(1);
    unmount();
    expect(removed).toBe(1);
  });
});
