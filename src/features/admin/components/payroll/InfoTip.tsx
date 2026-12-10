import { Info } from "lucide-react";
import { useId, useRef, type PointerEvent, type ReactNode } from "react";
import styles from "./InfoTip.module.css";

/**
 * An "i" button that explains a term: a toggletip (modern-web-guidance
 * interest-triggered-tooltips). Click, tap and Enter open it everywhere
 * (`popovertarget`). Hover opens it too: through `interestfor` where interest
 * invokers are shipped, and through a pointer handler where they are not, so
 * the same hover works in every browser. A tip opened by a click stays put
 * until Escape or a click away. Escape and clicking away close it.
 * Keep it outside any <label>, or a click on it would toggle the control.
 */

// React's types do not know `interestfor` yet; unknown attributes pass through.
const interest = (id: string) => ({ interestfor: id }) as Record<string, string>;

/** Does this browser ship interest invokers (hover without our help)? */
function hasInterest(): boolean {
  return typeof HTMLElement !== "undefined" && "interestForElement" in HTMLElement.prototype;
}

/** `showPopover` takes the invoker as its source (Chrome 128+): without it a
 *  programmatic open has no implicit anchor and lands in the top-left corner. */
type AnchoredPopover = HTMLElement & {
  showPopover?: (options?: { source?: Element }) => void;
};

export function InfoTip({
  label,
  title,
  wide = false,
  children,
}: {
  /** The button's accessible name, e.g. "What does Staged mean?". */
  label: string;
  title: string;
  /** Room for a table or a short explainer (up to 440px). */
  wide?: boolean;
  /** Short text, lists, tables, and a <small> for a secondary note. */
  children: ReactNode;
}) {
  const id = useId();
  const tipRef = useRef<HTMLDivElement>(null);
  // A tip the mouse opened closes when the mouse leaves; one a click opened
  // stays, so it can be read without holding the pointer still.
  const openedByHover = useRef(false);
  // Crossing the gap between the icon and the tip must not close it, so the
  // close waits long enough for the pointer to land on the tip.
  const closeTimer = useRef<number | null>(null);

  const cancelClose = () => {
    if (closeTimer.current !== null) {
      window.clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
  };

  const closeHover = () => {
    if (!openedByHover.current) return;
    openedByHover.current = false;
    tipRef.current?.hidePopover?.();
  };

  const showForHover = (event: PointerEvent<HTMLButtonElement>) => {
    if (event.pointerType !== "mouse" || hasInterest()) return;
    cancelClose();
    const tip = tipRef.current as AnchoredPopover | null;
    if (!tip || tip.matches(":popover-open")) return;
    tip.showPopover?.({ source: event.currentTarget });
    openedByHover.current = true;
  };

  const hideForHover = (event: PointerEvent<HTMLButtonElement>) => {
    if (event.pointerType !== "mouse" || hasInterest() || !openedByHover.current) return;
    cancelClose();
    closeTimer.current = window.setTimeout(closeHover, 200);
  };

  return (
    <>
      <button
        type="button"
        className={styles.trigger}
        aria-label={label}
        popoverTarget={id}
        popoverTargetAction="show"
        onPointerEnter={showForHover}
        onPointerLeave={hideForHover}
        onClick={() => {
          cancelClose();
          openedByHover.current = false;
        }}
        {...interest(id)}
      >
        <Info size={14} strokeWidth={1.75} aria-hidden="true" />
      </button>
      <div
        id={id}
        ref={tipRef}
        popover="auto"
        role="tooltip"
        className={wide ? `${styles.tip} ${styles.tipWide}` : styles.tip}
        onPointerEnter={cancelClose}
        onPointerLeave={(event) => {
          if (event.pointerType === "mouse" && !hasInterest()) closeHover();
        }}
      >
        <strong className={styles.title}>{title}</strong>
        {children}
      </div>
    </>
  );
}
