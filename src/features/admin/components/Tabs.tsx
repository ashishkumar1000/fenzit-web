import type { FocusEvent } from "react";
import { Link, useLocation } from "react-router";
import styles from "./Tabs.module.css";

const EDGE_GAP = 8;

function positivePx(...values: Array<string | undefined>): number {
  for (const value of values) {
    const parsed = Number.parseFloat(value ?? "");
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  return EDGE_GAP;
}

function inlineShorthand(value: string): [string, string] {
  const parts = value.trim().split(/\s+/);
  return [parts[0] ?? "", parts[1] ?? parts[0] ?? ""];
}

/**
 * Bring a tab fully into its strip's own viewport — sideways only, so the
 * page itself never moves. Used when the active tab mounts/changes and when
 * keyboard focus visits a tab, so a deep link or a long strip never hides
 * the section the page is on. Exported for the config tab strip, which has
 * its own glyphs but the same horizontal scroller pattern.
 *
 * The edge gap follows the strip's scroll padding so a tab never comes to
 * rest inside the fade band when the strip sets one (Tabs uses the fade
 * width); strips without it keep the small default gap.
 */
export function revealTab(tab: HTMLElement | null): void {
  if (tab === null) return;
  const strip = tab.closest("nav");
  if (strip === null) return;
  const view = strip.getBoundingClientRect();
  const box = tab.getBoundingClientRect();
  if (box.width === 0 && box.height === 0) return;
  const style = getComputedStyle(strip);
  const [inlineStart, inlineEnd] = inlineShorthand(style.scrollPaddingInline ?? "");
  const fallback = style.getPropertyValue("--tabs-fade-size");
  const startGap = positivePx(
    style.scrollPaddingLeft,
    style.scrollPaddingInlineStart,
    inlineStart,
    fallback,
  );
  const endGap = positivePx(
    style.scrollPaddingRight,
    style.scrollPaddingInlineEnd,
    inlineEnd,
    fallback,
  );
  // scrollLeft snaps to whole pixels on some engines, so round the scroll
  // distance up — a fractional distance could leave the tab a sub-pixel
  // inside the fade band instead of clear of it.
  if (box.left < view.left) {
    strip.scrollLeft -= Math.ceil(view.left - box.left + startGap);
  } else if (box.right > view.right) {
    strip.scrollLeft += Math.ceil(box.right - view.right + endGap);
  }
}

function onTabFocus(event: FocusEvent<HTMLAnchorElement>): void {
  revealTab(event.currentTarget);
}

/**
 * A page's tab strip — the sections that used to stack in one long scroll now
 * live one tab each, and a tab change is plain navigation (`?tab=`). The
 * loader reads that same param, so only the active tab's data is fetched;
 * the first tab is the address with no param at all.
 *
 * Rendered as links, not ARIA tabs: each tab is a real address (deep-linkable,
 * refresh-safe), so the browser's own link keyboard behaviour is the right
 * one — the active tab is marked with aria-current like every other
 * navigation switcher in the console.
 */
export function Tabs({
  basePath,
  tabs,
  current,
  preserveSearch = false,
}: {
  basePath: string;
  /** `badge`, when present, is a small count beside the label — e.g. the
   *  approvals waiting on the Approval tab. */
  tabs: Array<{
    value: string;
    label: string;
    badge?: string;
    /** A full address override — the holidays pages' tabs are three sibling
     *  paths (Calendar / Full List / Bulk Upload), not ?tab= panels. */
    to?: string;
  }>;
  /** The active tab's value. */
  current: string;
  /** Carry the current address's other params (filters, sort, page) into the
   *  tab links, so switching tabs and coming back returns to the same view.
   *  Off by default: a tab whose params mean something different per section
   *  would otherwise inherit them. */
  preserveSearch?: boolean;
}) {
  const location = useLocation();
  // `tab` is the tab strip's own param; everything else belongs to the page.
  const carried = new URLSearchParams(preserveSearch ? location.search : "");
  carried.delete("tab");
  const query = carried.toString();

  const hrefFor = (tab: { value: string; to?: string }): string => {
    if (tab.to !== undefined) return tab.to;
    const isFirst = tab.value === tabs[0]?.value;
    if (query === "") return isFirst ? basePath : `${basePath}?tab=${tab.value}`;
    return `${basePath}?${query}${isFirst ? "" : `&tab=${tab.value}`}`;
  };

  return (
    <nav className={styles.bar} aria-label="Page sections">
      {tabs.map((tab) => (
        <Link
          key={tab.value}
          to={hrefFor(tab)}
          className={tab.value === current ? styles.tabActive : styles.tab}
          aria-current={tab.value === current ? "page" : undefined}
          ref={tab.value === current ? revealTab : undefined}
          onFocus={onTabFocus}
        >
          {tab.label}
          {tab.badge !== undefined ? <span className={styles.badge}>{tab.badge}</span> : null}
        </Link>
      ))}
    </nav>
  );
}
