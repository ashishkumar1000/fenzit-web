import { useId, useLayoutEffect, useRef, useState } from "react";
import { Check, ChevronDown, Search } from "lucide-react";
import styles from "./ScopeMultiSelect.module.css";

export interface ScopeOption {
  value: string;
  label: string;
  meta?: string;
}

// The console renders in the browser (admin routes are not prerendered), so a
// layout effect positions the open panel before paint without a flash.
const usePanelLayoutEffect = typeof window === "undefined" ? () => {} : useLayoutEffect;

/** Multi-select filter for report scopes (offices / enrolled employees).
 *  A disclosure of toggle buttons: an "All" row clears the selection, each
 *  option toggles independently, and Done/Escape returns focus to the
 *  trigger. The panel clamps inside the viewport on narrow screens. */
export function ScopeMultiSelect({
  label,
  allLabel,
  unit,
  options,
  selected,
  onChange,
  searchPlaceholder,
  emptyText = "No options available.",
  maxSelected,
}: {
  label: string;
  allLabel: string;
  /** Plural noun for the summary, e.g. "offices" / "employees". */
  unit: string;
  options: ScopeOption[];
  selected: string[];
  onChange: (next: string[]) => void;
  searchPlaceholder?: string;
  emptyText?: string;
  /** Backend cap on selected ids; reaching it disables adding more. */
  maxSelected?: number;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const panelId = useId();
  const labelId = useId();
  const valueId = useId();
  const wrapRef = useRef<HTMLSpanElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLSpanElement>(null);

  usePanelLayoutEffect(() => {
    if (!open) return;
    function placePanel(): void {
      const wrap = wrapRef.current;
      const panel = panelRef.current;
      if (!wrap || !panel) return;
      const gutter = 16;
      const gap = 8;
      const wrapRect = wrap.getBoundingClientRect();
      panel.style.maxHeight = "none";
      panel.style.top = "";
      panel.style.bottom = "";
      const panelRect = panel.getBoundingClientRect();
      const vw = document.documentElement.clientWidth;
      const vh = document.documentElement.clientHeight;
      const left = Math.min(
        Math.max(wrapRect.left, gutter),
        Math.max(gutter, vw - gutter - panelRect.width),
      );
      panel.style.left = `${left - wrapRect.left}px`;

      const maxViewportHeight = Math.max(0, vh - 2 * gutter);
      const below = Math.max(0, vh - gutter - (wrapRect.bottom + gap));
      const above = Math.max(0, wrapRect.top - gap - gutter);
      const minUsable = Math.min(panelRect.height, 240);
      const placeAbove = below < minUsable && above > below;
      const available = placeAbove ? above : below;
      const maxHeight = Math.max(
        0,
        Math.min(panelRect.height, available || maxViewportHeight, maxViewportHeight),
      );
      panel.style.maxHeight = `${maxHeight}px`;
      const height = panel.getBoundingClientRect().height;
      if (placeAbove && available >= Math.min(height, 160)) {
        const panelBottom = Math.max(gutter + height, Math.min(wrapRect.top - gap, vh - gutter));
        panel.style.top = "auto";
        panel.style.bottom = `${wrapRect.bottom - panelBottom}px`;
      } else {
        const idealTop = placeAbove ? wrapRect.top - gap - height : wrapRect.bottom + gap;
        const top = Math.min(Math.max(idealTop, gutter), Math.max(gutter, vh - gutter - height));
        panel.style.top = `${top - wrapRect.top}px`;
      }
    }
    let frame = 0;
    const schedule = (): void => {
      if (frame !== 0) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        placePanel();
      });
    };
    function onScroll(event: Event): void {
      const target = event.target;
      if (target instanceof Node && panelRef.current?.contains(target)) return;
      schedule();
    }
    placePanel();
    window.addEventListener("resize", placePanel);
    window.addEventListener("scroll", onScroll, { passive: true, capture: true });
    return () => {
      if (frame !== 0) window.cancelAnimationFrame(frame);
      window.removeEventListener("resize", placePanel);
      window.removeEventListener("scroll", onScroll, { capture: true });
    };
  }, [open]);

  const summary =
    selected.length === 0
      ? allLabel
      : selected.length === 1
        ? (options.find((option) => option.value === selected[0])?.label ?? allLabel)
        : `${selected.length} ${unit}`;
  const needle = query.trim().toLowerCase();
  const visible = options.filter((option) =>
    `${option.label} ${option.meta ?? ""}`.toLowerCase().includes(needle),
  );

  function closeAndRestoreFocus(): void {
    triggerRef.current?.focus();
    setOpen(false);
    setQuery("");
  }

  const atCap = maxSelected !== undefined && selected.length >= maxSelected;

  function toggle(value: string): void {
    if (selected.includes(value)) {
      onChange(selected.filter((item) => item !== value));
      return;
    }
    if (atCap) return;
    onChange([...selected, value]);
  }

  return (
    <span
      className={styles.wrap}
      ref={wrapRef}
      onKeyDown={(event) => {
        if (event.key === "Escape" && open) {
          event.stopPropagation();
          closeAndRestoreFocus();
        }
      }}
      onBlur={(event) => {
        const next = event.relatedTarget as Node | null;
        if (next !== null && !wrapRef.current?.contains(next)) {
          setOpen(false);
          setQuery("");
        }
      }}
    >
      <span id={labelId} className={styles.label}>
        {label}
      </span>
      <button
        type="button"
        ref={triggerRef}
        className={open ? styles.triggerOpen : styles.trigger}
        onClick={() => {
          if (open) {
            setOpen(false);
            setQuery("");
          } else {
            setOpen(true);
          }
        }}
        aria-labelledby={`${labelId} ${valueId}`}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
      >
        <span id={valueId} className={styles.value}>
          {summary}
        </span>
        <ChevronDown
          size={16}
          className={open ? styles.chevronUp : styles.chevron}
          aria-hidden="true"
        />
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
            {searchPlaceholder !== undefined ? (
              <span className={styles.searchRow}>
                <Search size={15} className={styles.searchIcon} aria-hidden="true" />
                <input
                  type="search"
                  className={styles.search}
                  placeholder={searchPlaceholder}
                  aria-label={searchPlaceholder}
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                />
              </span>
            ) : null}
            <span className={styles.options}>
              <button
                type="button"
                aria-pressed={selected.length === 0}
                className={styles.option}
                onClick={() => onChange([])}
              >
                <span
                  className={selected.length === 0 ? styles.checkOn : styles.check}
                  aria-hidden="true"
                >
                  {selected.length === 0 ? <Check size={12} strokeWidth={2.5} /> : null}
                </span>
                <span className={styles.optionText}>{allLabel}</span>
              </button>
              {visible.map((option) => {
                const checked = selected.includes(option.value);
                const unavailable = !checked && atCap;
                return (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={checked}
                    className={styles.option}
                    disabled={unavailable}
                    onClick={() => toggle(option.value)}
                  >
                    <span className={checked ? styles.checkOn : styles.check} aria-hidden="true">
                      {checked ? <Check size={12} strokeWidth={2.5} /> : null}
                    </span>
                    <span className={styles.optionText}>{option.label}</span>
                    {option.meta ? <span className={styles.optionMeta}>{option.meta}</span> : null}
                  </button>
                );
              })}
              {visible.length === 0 ? (
                <span className={styles.noOptions}>
                  {options.length === 0 ? emptyText : "No options match."}
                </span>
              ) : null}
            </span>
            <span className={styles.footer}>
              {atCap ? <span className={styles.capNote}>Up to {maxSelected} selected</span> : null}
              <button type="button" className={styles.done} onClick={closeAndRestoreFocus}>
                Done
              </button>
            </span>
          </span>
        </>
      ) : null}
    </span>
  );
}
