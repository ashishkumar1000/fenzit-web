import { useCallback, useRef, useState, type MouseEvent } from "react";

const BACKGROUND_SELECTOR = "main, footer, a[href='#main']";
const DESKTOP_QUERY = "(min-width: 1024px)";
const HEADER_HEIGHT_VAR = "--header-h";

function setBackgroundInert(inert: boolean): void {
  if (typeof document === "undefined") return;
  document.querySelectorAll(BACKGROUND_SELECTOR).forEach((element) => {
    element.toggleAttribute("inert", inert);
  });
}

function supportsNativePopover(): boolean {
  if (typeof HTMLElement === "undefined") return false;
  const proto = HTMLElement.prototype;
  return (
    typeof Object.hasOwn === "function" &&
    Object.hasOwn(proto, "popover") &&
    typeof proto.showPopover === "function" &&
    typeof proto.hidePopover === "function" &&
    typeof proto.togglePopover === "function"
  );
}

/**
 * Native Popover primary, with an identical CSS [data-open="true"] fallback for
 * engines without the API. Feature detection runs in ref callbacks so the
 * pre-rendered HTML keeps its static popover attributes (no hydration mismatch).
 * Global listeners and observers clean up on unmount, and every close path
 * removes background inert.
 */
export function useHeaderMenu() {
  const [open, setOpen] = useState(false);
  const openRef = useRef(false);
  const modeRef = useRef<"native" | "fallback" | null>(null);
  const suppressFocusReturnRef = useRef(false);
  const headerRef = useRef<HTMLElement | null>(null);
  const lastHeaderHeightRef = useRef<string | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const sheetRef = useRef<HTMLDivElement | null>(null);

  // Keep the sticky header's real height available to the sheet top and page
  // targets (--header-h). The 56px token + safe-area calc is the no-JS fallback.
  const syncHeaderHeight = useCallback(() => {
    const header = headerRef.current;
    if (!header) return;
    const height = header.getBoundingClientRect().height;
    if (!Number.isFinite(height) || height <= 0) return;
    const next = `${height.toFixed(2)}px`;
    if (lastHeaderHeightRef.current === next) return;
    lastHeaderHeightRef.current = next;
    document.documentElement.style.setProperty(HEADER_HEIGHT_VAR, next);
  }, []);

  const isSheetOpen = useCallback((): boolean => {
    if (modeRef.current !== "native") return openRef.current;
    const sheet = sheetRef.current;
    if (sheet) {
      try {
        if (sheet.matches(":popover-open")) return true;
      } catch {
        // Engines without :popover-open fall back to the React open state.
      }
    }
    return openRef.current;
  }, []);

  const resolveMode = useCallback((): "native" | "fallback" => {
    const mode = modeRef.current ?? (supportsNativePopover() ? "native" : "fallback");
    modeRef.current = mode;
    document.documentElement.dataset.popoverMode = mode;
    return mode;
  }, []);

  const handleClosed = useCallback(() => {
    setBackgroundInert(false);
    if (suppressFocusReturnRef.current) {
      suppressFocusReturnRef.current = false;
      return;
    }
    const sheet = sheetRef.current;
    const active = document.activeElement;
    if (!active || active === document.body || (sheet !== null && sheet.contains(active))) {
      buttonRef.current?.focus({ preventScroll: true });
    }
  }, []);

  const applyOpen = useCallback(
    (next: boolean) => {
      openRef.current = next;
      setOpen(next);
      if (next) {
        suppressFocusReturnRef.current = false;
        syncHeaderHeight();
        setBackgroundInert(true);
      } else {
        handleClosed();
      }
    },
    [handleClosed, syncHeaderHeight],
  );

  const closeSheet = useCallback(
    (returnFocus: boolean) => {
      if (!isSheetOpen()) return;
      if (!returnFocus) suppressFocusReturnRef.current = true;
      const sheet = sheetRef.current;
      if (modeRef.current === "native") {
        sheet?.hidePopover?.();
      } else if (sheet) {
        sheet.removeAttribute("data-open");
        applyOpen(false);
      }
      if (returnFocus) buttonRef.current?.focus({ preventScroll: true });
    },
    [applyOpen, isSheetOpen],
  );

  // Fallback disclosure toggle only; native browsers toggle popovertarget themselves.
  const handleButtonClick = useCallback(
    (event: MouseEvent<HTMLButtonElement>) => {
      if (modeRef.current !== "fallback") return;
      event.preventDefault();
      const sheet = sheetRef.current;
      if (!sheet) return;
      if (openRef.current) {
        sheet.removeAttribute("data-open");
        applyOpen(false);
      } else {
        syncHeaderHeight();
        sheet.setAttribute("data-open", "true");
        applyOpen(true);
      }
    },
    [applyOpen, syncHeaderHeight],
  );

  // One handler on the sheet root covers nav rows, Start free, WhatsApp and Call.
  const handleSheetClick = useCallback(
    (event: MouseEvent<HTMLDivElement>) => {
      const anchor = event.target instanceof Element ? event.target.closest("a") : null;
      if (anchor === null || !isSheetOpen()) return;
      closeSheet(true);
    },
    [closeSheet, isSheetOpen],
  );

  const setHeader = useCallback(
    (node: HTMLElement | null) => {
      headerRef.current = node;
      if (!node) return;
      const measure = () => syncHeaderHeight();
      measure();
      let observer: ResizeObserver | null = null;
      if (typeof ResizeObserver === "function") {
        observer = new ResizeObserver(measure);
        observer.observe(node);
      } else {
        window.addEventListener("resize", measure);
      }
      return () => {
        observer?.disconnect();
        if (observer === null) window.removeEventListener("resize", measure);
        lastHeaderHeightRef.current = null;
        setBackgroundInert(false);
        document.documentElement.style.removeProperty(HEADER_HEIGHT_VAR);
      };
    },
    [syncHeaderHeight],
  );

  const setButton = useCallback(
    (node: HTMLButtonElement | null) => {
      buttonRef.current = node;
      if (!node) return;
      if (resolveMode() === "fallback") node.removeAttribute("popovertarget");
    },
    [resolveMode],
  );

  const setSheet = useCallback(
    (node: HTMLDivElement | null) => {
      sheetRef.current = node;
      if (!node) return;
      const native = resolveMode() === "native";
      if (!native) node.removeAttribute("popover");

      const handleToggle = (event: Event) => {
        const state = (event as Event & { newState?: string }).newState;
        if (state !== undefined) applyOpen(state === "open");
      };
      const handleKeyDown = (event: KeyboardEvent) => {
        if (event.key === "Escape" && modeRef.current === "fallback" && openRef.current) {
          event.preventDefault();
          closeSheet(true);
        }
      };
      // Focus entering any control outside the sheet/button also closes (covers
      // tabbing back from browser chrome when relatedTarget was null).
      const handleFocusIn = (event: FocusEvent) => {
        if (!openRef.current) return;
        const target = event.target;
        if (!(target instanceof Node)) return;
        const button = buttonRef.current;
        if (node.contains(target) || (button !== null && button.contains(target))) return;
        closeSheet(false);
      };
      const handlePointerDown = (event: PointerEvent) => {
        if (modeRef.current !== "fallback" || !openRef.current) return;
        const target = event.target;
        if (!(target instanceof Node)) return;
        const button = buttonRef.current;
        if (node.contains(target) || (button !== null && button.contains(target))) return;
        closeSheet(true);
        window.setTimeout(() => {
          if (
            !openRef.current &&
            (!document.activeElement || document.activeElement === document.body)
          ) {
            buttonRef.current?.focus({ preventScroll: true });
          }
        }, 0);
      };
      const desktop =
        typeof window.matchMedia === "function" ? window.matchMedia(DESKTOP_QUERY) : null;
      const handleBreakpoint = (event: MediaQueryListEvent) => {
        if (event.matches && isSheetOpen()) closeSheet(false);
      };

      if (native) {
        node.addEventListener("toggle", handleToggle);
      } else {
        document.addEventListener("keydown", handleKeyDown);
        document.addEventListener("pointerdown", handlePointerDown);
      }
      document.addEventListener("focusin", handleFocusIn);
      if (desktop) {
        if (typeof desktop.addEventListener === "function") {
          desktop.addEventListener("change", handleBreakpoint);
        } else {
          desktop.addListener?.(handleBreakpoint);
        }
      }
      return () => {
        if (native) {
          node.removeEventListener("toggle", handleToggle);
        } else {
          document.removeEventListener("keydown", handleKeyDown);
          document.removeEventListener("pointerdown", handlePointerDown);
        }
        document.removeEventListener("focusin", handleFocusIn);
        if (desktop) {
          if (typeof desktop.removeEventListener === "function") {
            desktop.removeEventListener("change", handleBreakpoint);
          } else {
            desktop.removeListener?.(handleBreakpoint);
          }
        }
        setBackgroundInert(false);
        delete document.documentElement.dataset.popoverMode;
      };
    },
    [applyOpen, closeSheet, isSheetOpen, resolveMode],
  );

  return {
    open,
    setHeader,
    setButton,
    setSheet,
    handleButtonClick,
    handleSheetClick,
  };
}
