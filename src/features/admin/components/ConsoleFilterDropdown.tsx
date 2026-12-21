import { useId, useLayoutEffect, useRef, useState } from "react";
import type { ComponentType } from "react";
import { SearchIcon, type ConsoleIconProps } from "../../../components/ui/consoleIcons";
import styles from "./ConsoleFilterDropdown.module.css";

export interface DropdownOption {
  value: string;
  /** The optional chip at the row's left, e.g. the "Off" mark. */
  chip?: {
    label: string;
    tone: "gray" | "sky" | "violet" | "green";
    Icon?: ComponentType<ConsoleIconProps>;
  };
  /** The row's text after the chip; omitted when the chip says it all. */
  text?: string;
  /** The whole-company count on the row's right. */
  count?: number;
}

/**
 * The console's filter dropdown: a pill trigger with the chosen value and its
 * count, opening a panel with a search box, the option rows (checkbox, chip,
 * count) and the Reset / Apply footer. One selection at a time — the page's
 * address carries one value per filter, so a second check replaces the first.
 * A transparent backdrop closes the panel on an outside click, and Escape
 * closes it from the keyboard; the layout effect below only keeps the open
 * panel inside the viewport.
 */
// The console renders in the browser (admin routes are not prerendered), so a
// layout effect positions the open panel before paint without a flash.
const usePanelLayoutEffect = typeof window === "undefined" ? () => {} : useLayoutEffect;
// One option row plus the list's top/bottom padding, so a side counts as usable
// only when it clears the panel's fixed chrome and still shows an option.
const MIN_OPTIONS_HEIGHT = 60;

export function ConsoleFilterDropdown({
  label,
  valueLabel,
  value,
  defaultValue,
  options,
  searchPlaceholder,
  apply,
  showSearch = true,
}: {
  label: string;
  /** The chosen value's word in the trigger, e.g. "All". */
  valueLabel: string;
  value: string;
  /** The reset target, e.g. "all". */
  defaultValue: string;
  options: DropdownOption[];
  searchPlaceholder?: string;
  /** Commits the pending value and closes the panel. */
  apply: (value: string) => void;
  /** The search row; a tiny option set doesn't need one. */
  showSearch?: boolean;
}) {
  const [open, setOpen] = useState(false);
  // The panel is a disclosure of toggle buttons, not a listbox: it holds a
  // search field and Apply/Reset. Naming it with aria-controls keeps the
  // trigger and panel related without promising a listbox keyboard contract.
  const panelId = useId();
  const wrapRef = useRef<HTMLSpanElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLSpanElement>(null);
  const searchRowRef = useRef<HTMLSpanElement>(null);
  const footerRef = useRef<HTMLSpanElement>(null);
  const [pending, setPending] = useState(value);
  const [search, setSearch] = useState("");

  // A panel is wider and taller than its pill trigger, so a trigger near any
  // viewport edge would push it past the 16px gutter. Clamp the panel inside
  // both axes while it is open (and on resize/orientation/scroll changes):
  // prefer below the trigger, flip above when below does not fit and above
  // has more room, and cap max-height to the chosen side so options scroll
  // internally while Reset/Apply stay visible. When neither side has room for
  // the fixed search/footer chrome plus a usable options row (short landscape
  // phones), fit the panel to the viewport instead, overlapping the trigger if
  // needed.
  usePanelLayoutEffect(() => {
    if (!open) return;
    function placePanel(): void {
      const wrap = wrapRef.current;
      const panel = panelRef.current;
      if (!wrap || !panel) return;
      const gutter = 16;
      const gap = 8;
      const wrapRect = wrap.getBoundingClientRect();

      // Reset the previous frame's constraints before measuring natural size,
      // so resizing from a short viewport does not leave the panel shrunk.
      // "none" also bypasses the stylesheet's 70dvh cap: on a short viewport
      // the viewport-fit fallback below needs the real content height.
      panel.style.maxHeight = "none";
      panel.style.top = "";
      panel.style.bottom = "";
      const panelRect = panel.getBoundingClientRect();
      const panelWidth = panelRect.width;
      const naturalHeight = panelRect.height;
      const chromeHeight =
        (searchRowRef.current?.getBoundingClientRect().height ?? 0) +
        (footerRef.current?.getBoundingClientRect().height ?? 0);

      // clientWidth/clientHeight are the layout viewport; window.inner*
      // can widen due to the initial un-positioned paint on mobile when a
      // panel overflows, which would make the clamp chase its own tail.
      const viewportWidth = document.documentElement.clientWidth;
      const viewportHeight = document.documentElement.clientHeight;
      const minLeft = gutter;
      const maxLeft = Math.max(gutter, viewportWidth - gutter - panelWidth);
      const left = Math.min(Math.max(wrapRect.left, minLeft), maxLeft);
      panel.style.left = `${left - wrapRect.left}px`;

      const maxViewportHeight = Math.max(0, viewportHeight - 2 * gutter);
      const below = Math.max(0, viewportHeight - gutter - (wrapRect.bottom + gap));
      const above = Math.max(0, wrapRect.top - gap - gutter);
      const fitsBelow = naturalHeight <= below;
      const placeAbove = !fitsBelow && above > below;
      const available = placeAbove ? above : below;
      const minSideHeight = Math.min(naturalHeight, chromeHeight + MIN_OPTIONS_HEIGHT);
      const sideUsable = available >= minSideHeight;
      const maxHeight = Math.max(
        0,
        Math.min(naturalHeight, sideUsable ? available : maxViewportHeight, maxViewportHeight),
      );
      panel.style.maxHeight = `${maxHeight}px`;
      // Measure again: a constrained panel may be shorter than its content,
      // and an above-placed panel must sit flush against the trigger.
      const height = panel.getBoundingClientRect().height;
      if (placeAbove && sideUsable) {
        // Anchor an above-flipped panel by its bottom edge so it stays flush
        // with the trigger when search filtering shrinks the option list. The
        // bottom-gutter clamp keeps it inside the viewport if the trigger has
        // scrolled below it, and scroll/resize re-placement keeps that current.
        const panelBottom = Math.max(
          gutter + height,
          Math.min(wrapRect.top - gap, viewportHeight - gutter),
        );
        panel.style.top = "auto";
        panel.style.bottom = `${wrapRect.bottom - panelBottom}px`;
      } else {
        const idealTop = placeAbove ? wrapRect.top - gap - height : wrapRect.bottom + gap;
        const top = Math.min(
          Math.max(idealTop, gutter),
          Math.max(gutter, viewportHeight - gutter - height),
        );
        panel.style.top = `${top - wrapRect.top}px`;
      }
    }
    let frame = 0;
    function schedulePlace(): void {
      if (frame !== 0) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        placePanel();
      });
    }
    function onScroll(event: Event): void {
      const target = event.target;
      // Scrolling the option list inside the panel must not re-place the panel;
      // only page/viewport scrolling moves the trigger under it.
      if (target instanceof Node && panelRef.current?.contains(target)) return;
      schedulePlace();
    }
    placePanel();
    window.addEventListener("resize", placePanel);
    window.addEventListener("scroll", onScroll, { passive: true, capture: true });
    const visualViewport = window.visualViewport;
    visualViewport?.addEventListener("resize", schedulePlace);
    visualViewport?.addEventListener("scroll", schedulePlace);
    return () => {
      if (frame !== 0) window.cancelAnimationFrame(frame);
      window.removeEventListener("resize", placePanel);
      window.removeEventListener("scroll", onScroll, { capture: true });
      visualViewport?.removeEventListener("resize", schedulePlace);
      visualViewport?.removeEventListener("scroll", schedulePlace);
    };
  }, [open]);
  const selected = options.find((option) => option.value === value);
  const count = selected?.count;
  const visible = options.filter((option) => {
    const words = `${option.chip?.label ?? ""} ${option.text ?? ""}`.toLowerCase();
    return words.includes(search.trim().toLowerCase());
  });

  function openPanel(): void {
    setPending(value);
    setSearch("");
    setOpen(true);
  }

  /** Close and return focus to the trigger only when the dismissal itself
   *  has no other focus target (Escape / backdrop / Apply). */
  function closeAndRestoreFocus(): void {
    triggerRef.current?.focus();
    setOpen(false);
  }

  function onKeyDown(event: React.KeyboardEvent): void {
    if (event.key === "Escape") {
      event.stopPropagation();
      closeAndRestoreFocus();
    }
  }

  function onBlur(event: React.FocusEvent<HTMLSpanElement>): void {
    const next = event.relatedTarget as Node | null;
    if (next !== null && !wrapRef.current?.contains(next)) {
      setOpen(false);
    }
  }

  return (
    <span className={styles.wrap} onKeyDown={onKeyDown} onBlur={onBlur} ref={wrapRef}>
      <button
        type="button"
        ref={triggerRef}
        className={open ? styles.triggerOpen : styles.trigger}
        onClick={() => (open ? setOpen(false) : openPanel())}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
      >
        <span className={styles.triggerLabel}>{label}:</span>
        <span className={styles.triggerValue}>{valueLabel}</span>
        {count !== undefined ? <span className={styles.triggerCount}>{count}</span> : null}
        <span className={open ? styles.chevronUp : styles.chevron} aria-hidden="true">
          ^
        </span>
      </button>
      {open ? (
        <>
          <span className={styles.backdrop} onClick={closeAndRestoreFocus} aria-hidden="true" />
          <span
            id={panelId}
            ref={panelRef}
            className={styles.panel}
            role="group"
            aria-label={label}
          >
            {showSearch ? (
              <span className={styles.searchRow} ref={searchRowRef}>
                <SearchIcon size={15} className={styles.searchIcon} />
                <input
                  type="search"
                  className={styles.search}
                  placeholder={searchPlaceholder}
                  aria-label={searchPlaceholder}
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />
              </span>
            ) : null}
            <span className={styles.options}>
              {visible.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={pending === option.value}
                  className={styles.option}
                  onClick={() => setPending(pending === option.value ? defaultValue : option.value)}
                >
                  <span
                    className={pending === option.value ? styles.checkOn : styles.check}
                    aria-hidden="true"
                  >
                    {pending === option.value ? "✓" : ""}
                  </span>
                  {option.chip ? (
                    <span className={styles.chip} data-tone={option.chip.tone}>
                      {option.chip.Icon ? <option.chip.Icon size={12} strokeWidth={2} /> : null}
                      {option.chip.label}
                    </span>
                  ) : null}
                  {option.text ? <span className={styles.optionText}>{option.text}</span> : null}
                  {option.count !== undefined ? (
                    <span className={styles.optionCount}>{option.count}</span>
                  ) : null}
                </button>
              ))}
              {visible.length === 0 ? (
                <span className={styles.noOptions}>No options match.</span>
              ) : null}
            </span>
            <span className={styles.footer} ref={footerRef}>
              <button
                type="button"
                className={styles.reset}
                onClick={() => setPending(defaultValue)}
              >
                Reset
              </button>
              <button
                type="button"
                className={styles.apply}
                onClick={() => {
                  apply(pending);
                  closeAndRestoreFocus();
                }}
              >
                Apply
              </button>
            </span>
          </span>
        </>
      ) : null}
    </span>
  );
}
