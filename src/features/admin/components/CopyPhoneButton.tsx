import { useRef, useState } from "react";
import { fmtPhone } from "../format";
import styles from "./CopyPhoneButton.module.css";

type CopyStatus = "idle" | "copied" | "error";

/** How long the visible "Copied" label stays before returning to "Copy". */
export const COPY_FEEDBACK_MS = 1500;

/** Phone with a one-tap copy: the number is the thing the owner pastes into
 *  a message, so copying it beats selecting text. The button keeps its full
 *  accessible name, while a polite live region announces the outcome and a
 *  refused clipboard write leaves a visible instruction to copy manually. */
export function CopyPhoneButton({
  countryCode,
  phoneNumber,
}: {
  countryCode: string;
  phoneNumber: string;
}) {
  const [status, setStatus] = useState<CopyStatus>("idle");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const full = `${countryCode} ${phoneNumber}`;

  const showStatus = (next: CopyStatus) => {
    if (timer.current !== null) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    setStatus(next);
    if (next === "copied") {
      timer.current = setTimeout(() => {
        timer.current = null;
        setStatus("idle");
      }, COPY_FEEDBACK_MS);
    }
  };

  const copy = async () => {
    try {
      const clipboard = navigator.clipboard;
      if (!clipboard?.writeText) throw new Error("Clipboard unavailable");
      await clipboard.writeText(full);
      showStatus("copied");
    } catch {
      showStatus("error");
    }
  };

  return (
    <span className={styles.phoneWrap}>
      <span className={styles.number}>{fmtPhone(countryCode, phoneNumber)}</span>
      <button
        type="button"
        className={styles.copyButton}
        data-status={status}
        aria-label={`Copy phone number ${full}`}
        onClick={() => void copy()}
      >
        {status === "copied" ? "Copied" : "Copy"}
      </button>
      <span
        className={status === "error" ? styles.error : styles.srOnly}
        role="status"
        aria-live="polite"
      >
        {status === "copied"
          ? "Phone number copied"
          : status === "error"
            ? `Could not copy — copy it manually: ${full}`
            : ""}
      </span>
    </span>
  );
}
