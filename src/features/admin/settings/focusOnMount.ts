/**
 * Focuses an alert line the moment it appears. A stable module-level callback
 * (not an inline arrow) so React runs it on mount only: the error paragraph is
 * conditionally rendered, so the failed save moves focus to it, and a re-render
 * while it stays visible does not steal focus again.
 */
export function focusOnMount(element: HTMLElement | null): void {
  element?.focus();
}
