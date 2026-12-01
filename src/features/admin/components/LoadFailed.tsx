import type { ReactNode } from "react";
import { useRevalidator } from "react-router";
import styles from "./LoadFailed.module.css";

/**
 * One failed load, said once: what could not load, and the retry that asks the
 * route to fetch it again. Every console screen uses this, so a transient
 * failure is never a dead end that sends the owner back to the menu.
 */
export function LoadFailed({
  children,
  retryLabel = "Try Again",
}: {
  children: ReactNode;
  /** The retry's wording, where a surface's own copy pins it. */
  retryLabel?: string;
}) {
  const revalidator = useRevalidator();
  const busy = revalidator.state !== "idle";
  return (
    <p className={styles.failed} role="alert">
      {children}
      <button
        type="button"
        className={styles.retry}
        onClick={() => revalidator.revalidate()}
        disabled={busy}
      >
        {busy ? "Trying…" : retryLabel}
      </button>
    </p>
  );
}
