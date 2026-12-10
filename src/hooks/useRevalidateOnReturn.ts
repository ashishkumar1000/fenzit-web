import { useEffect, useRef } from "react";

/**
 * Calls `revalidate` when the browser tab becomes visible again and
 * `shouldRevalidate()` says so. The check runs at the moment of return (not at
 * render), so a page left open for days still reads the clock fresh. When it
 * answers false, a tab switch fires no request at all.
 */
export function useRevalidateOnReturn(
  enabled: boolean,
  shouldRevalidate: () => boolean,
  revalidate: () => void,
): void {
  const check = useRef(shouldRevalidate);
  useEffect(() => {
    check.current = shouldRevalidate;
  });
  useEffect(() => {
    if (!enabled) return;
    const onVisibility = () => {
      if (document.visibilityState === "visible" && check.current()) revalidate();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [enabled, revalidate]);
}
