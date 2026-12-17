import type { RefObject } from "react";
import { Button } from "../../components/ui/Button";
import styles from "./MeSliceFailure.module.css";

/** A failed slice's message and Retry. While a retry is in flight the button
 *  stays focusable (the click guard ignores a second press) so keyboard focus
 *  does not drop to the body; the row is busy and a status region announces
 *  "Retrying…", then the page restores focus to the card or its alert. */
export function MeSliceFailure({
  message,
  alertRef,
  checking,
  onRetry,
}: {
  message: string;
  alertRef: RefObject<HTMLParagraphElement | null>;
  checking: boolean;
  onRetry: () => void;
}) {
  return (
    <div className={styles.failureRow} aria-busy={checking ? true : undefined}>
      <p ref={alertRef} tabIndex={-1} className={styles.failed} role="alert">
        {message}
      </p>
      <Button
        onClick={() => {
          if (!checking) onRetry();
        }}
      >
        {checking ? "Retrying…" : "Retry"}
      </Button>
      <span className={styles.srOnly} role="status">
        {checking ? "Retrying…" : ""}
      </span>
    </div>
  );
}
