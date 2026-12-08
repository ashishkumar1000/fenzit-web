import type { ReactNode } from "react";
import { useRevalidator } from "react-router";
import { FailedSplit } from "./FailedSplit";
import styles from "./LoadFailed.module.css";

/**
 * One failed load, said once: what could not load, and the retry that asks the
 * route to fetch it again. Every console screen uses this, so a transient
 * failure is never a dead end that sends the owner back to the menu.
 *
 * A surface that wants the console's scene passes it as `art` and gets the
 * shared split — the sentence first, the drawing beside it. Without `art` the
 * markup is exactly the plain sentence and retry it has always been.
 */
export function LoadFailed({
  children,
  retryLabel = "Try Again",
  art,
  compact = false,
}: {
  children: ReactNode;
  /** The retry's wording, where a surface's own copy pins it. */
  retryLabel?: string;
  /** The scene beside the sentence; `false` or absent keeps the plain mark-up. */
  art?: ReactNode | false;
  /** A card-sized failure: the shared split's smaller drawing. */
  compact?: boolean;
}) {
  const revalidator = useRevalidator();
  const busy = revalidator.state !== "idle";
  const copy = (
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
  if (!art) return copy;
  return (
    <FailedSplit art={art} compact={compact}>
      {copy}
    </FailedSplit>
  );
}
