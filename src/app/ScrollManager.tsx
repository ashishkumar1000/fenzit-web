import { useContext, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { ScrollRestoration, UNSAFE_DataRouterStateContext, useLocation } from "react-router";

const useIsomorphicLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** Decode a URL fragment into the element id it names. Returns null for an empty,
 * malformed, or non-hash value so callers never pass a bad selector to the DOM. */
export function hashElementId(hash: string): string | null {
  if (!hash.startsWith("#") || hash.length < 2) return null;
  try {
    const id = decodeURIComponent(hash.slice(1));
    return id.length > 0 ? id : null;
  } catch {
    return null;
  }
}

/** Find the element a fragment points at, or null when the page has no such anchor. */
export function hashTarget(hash: string): HTMLElement | null {
  if (typeof document === "undefined") return null;
  const id = hashElementId(hash);
  return id === null ? null : document.getElementById(id);
}

/**
 * Scroll to the element named by a URL fragment. The jump is instant so a deep link
 * does not animate down a long page, and the element's own scroll-margin-top clears
 * the sticky header. Focus is left alone: a plain hash route must not steal it.
 */
export function scrollToHash(hash: string): boolean {
  const target = hashTarget(hash);
  if (!target) return false;
  target.scrollIntoView({ block: "start", inline: "nearest", behavior: "instant" });
  return true;
}

/** Jump to the top regardless of the global `scroll-behavior: smooth` on html. */
function scrollToTopInstant(): void {
  window.scrollTo({ left: 0, top: 0, behavior: "instant" });
}

/**
 * Scrolls to a fragment after the route has rendered. React Router's ScrollRestoration
 * does this only when it does not start from hydrated data, so a direct load of a
 * hashed URL (and a full-page link into one) used to stay at the top. This handles
 * both initial loads and later navigations, waiting for a missing target through DOM
 * mutations instead of timers. Unknown fragments open the new page at the top, as
 * the router's own scroll handling does.
 */
function HashScroll() {
  const location = useLocation();
  const handled = useRef<string | null>(null);
  const signature = `${location.key}:${location.pathname}${location.search}${location.hash}`;

  useIsomorphicLayoutEffect(() => {
    if (typeof window === "undefined") return;
    const hash = location.hash;
    if (hash === "") {
      // Remember the unhashed location too, so going forward to a hash entry that
      // was handled before scrolls to its section again.
      handled.current = signature;
      return;
    }
    if (handled.current === signature) return;
    if (hashElementId(hash) === null) {
      handled.current = signature;
      scrollToTopInstant();
      return;
    }

    let active = true;
    let observer: MutationObserver | null = null;
    const scrollIfReady = (): boolean => {
      if (!active) return false;
      if (scrollToHash(hash)) {
        handled.current = signature;
        return true;
      }
      return false;
    };

    if (scrollIfReady()) {
      return () => {
        active = false;
      };
    }

    // The route's markup is committed before effects run, so a missing target is
    // usually an unknown fragment. Start at the top like a normal page change, and
    // keep watching for content that renders the anchor a moment later. Watch the
    // app root when present to skip mutation noise from overlays outside it.
    scrollToTopInstant();
    const root = document.getElementById("root") ?? document.body;
    if (typeof MutationObserver !== "undefined" && root) {
      observer = new MutationObserver(() => {
        if (scrollIfReady()) {
          observer?.disconnect();
          observer = null;
        }
      });
      observer.observe(root, { childList: true, subtree: true });
    }
    return () => {
      active = false;
      observer?.disconnect();
    };
  }, [signature, location.hash]);

  return null;
}

/**
 * Keeps React Router's scroll restoration for ordinary navigation and back/forward,
 * but lets HashScroll own hashed locations. Without this both components would act
 * on the same hash navigation: the router would scroll smoothly and this module
 * would jump, which is the double scroll this wrapper prevents.
 *
 * This relies on React Router's private DataRouterStateContext and state shape to
 * force `restoreScrollPosition: false`; there is no public equivalent. The
 * scrollIntoView call-count tests guard against an internal change silently
 * re-enabling the built-in scroll on upgrade.
 */
function ManagedScrollRestoration() {
  const { hash } = useLocation();
  const state = useContext(UNSAFE_DataRouterStateContext);
  const value = useMemo(() => {
    if (!state || hash === "") return state;
    return { ...state, restoreScrollPosition: false as const };
  }, [state, hash]);

  if (!state) return <ScrollRestoration />;
  return (
    <UNSAFE_DataRouterStateContext.Provider value={value}>
      <ScrollRestoration />
    </UNSAFE_DataRouterStateContext.Provider>
  );
}

/** Router scroll handling shared by every route inside the root layout. */
export function ScrollManager() {
  return (
    <>
      <ManagedScrollRestoration />
      <HashScroll />
    </>
  );
}
