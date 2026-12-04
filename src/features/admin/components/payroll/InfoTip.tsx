import { useId, type ReactNode } from "react";
import styles from "./InfoTip.module.css";

/**
 * An "i" button that explains a term: a toggletip (modern-web-guidance
 * interest-triggered-tooltips). Click, tap and Enter open it everywhere
 * (`popovertarget`); hover and focus open it too where interest invokers
 * exist (`interestfor`, no polyfill). Escape and clicking away close it.
 * Keep it outside any <label>, or a click on it would toggle the control.
 */

// React's types do not know `interestfor` yet; unknown attributes pass through.
const interest = (id: string) => ({ interestfor: id }) as Record<string, string>;

export function InfoTip({
  label,
  title,
  children,
}: {
  /** The button's accessible name, e.g. "What does Staged mean?". */
  label: string;
  title: string;
  /** Short text, lists, and a <small> for a secondary note. */
  children: ReactNode;
}) {
  const id = useId();
  return (
    <>
      <button
        type="button"
        className={styles.trigger}
        aria-label={label}
        popoverTarget={id}
        popoverTargetAction="show"
        {...interest(id)}
      >
        <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
          <circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" strokeWidth="1.4" />
          <path d="M8 7.2v3.6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          <circle cx="8" cy="4.9" r="0.9" fill="currentColor" />
        </svg>
      </button>
      <div id={id} popover="auto" role="tooltip" className={styles.tip}>
        <strong className={styles.title}>{title}</strong>
        {children}
      </div>
    </>
  );
}
