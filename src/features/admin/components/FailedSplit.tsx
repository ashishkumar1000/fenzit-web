import type { ReactNode } from "react";
import { SectionUnavailableArt } from "./SectionUnavailableArt";
import styles from "./FailedSplit.module.css";

/**
 * One failed read, laid out the same way everywhere: what could not load and
 * its retry first, the scene second. The words are the contract and come first
 * in the DOM; the drawing is decoration and always follows them. The scene
 * sits beside the copy from tablet width on and under it below that. `compact`
 * keeps the drawing smaller where the split lives inside a card that is
 * already dense.
 */
export function FailedSplit({
  children,
  art = <SectionUnavailableArt />,
  compact = false,
}: {
  /** The sentence and its retry — the whole of what a reader needs. */
  children: ReactNode;
  /** The scene beside the copy; `false` drops it entirely. */
  art?: ReactNode | false;
  /** The narrow report card's smaller drawing. */
  compact?: boolean;
}) {
  return (
    <div className={compact ? `${styles.split} ${styles.compact}` : styles.split}>
      <div className={styles.copy}>{children}</div>
      {art === false ? null : <div className={styles.art}>{art}</div>}
    </div>
  );
}
