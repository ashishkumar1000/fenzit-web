import type { ReactNode } from "react";
import { useRevalidator } from "react-router";
import styles from "./LoadFailed.module.css";

/**
 * One failed load, said once: what could not load, and the retry that asks the
 * route to fetch it again. Every console screen uses this, so a transient
 * failure is never a dead end that sends the owner back to the menu.
 */
export function LoadFailed({ children }: { children: ReactNode }) {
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
        {busy ? "Trying…" : "Try Again"}
      </button>
    </p>
  );
}
