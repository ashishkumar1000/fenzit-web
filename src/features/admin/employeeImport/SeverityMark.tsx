import { CircleAlert, CircleCheck, Minus, TriangleAlert } from "lucide-react";
import styles from "./SeverityMark.module.css";

export type Severity = "error" | "warning" | "ready" | "neutral";

const ICON = {
  error: CircleAlert,
  warning: TriangleAlert,
  ready: CircleCheck,
  neutral: Minus,
} as const;

/**
 * One mark per row, at the row's left edge. Decorative on purpose: DESIGN
 * requires every colour to sit beside a word, and the word lives in the status
 * cell or the message line, so a screen reader hears it once.
 */
export function SeverityMark({ level }: { level: Severity }) {
  const Icon = ICON[level];
  return (
    <span className={styles.mark} data-level={level} aria-hidden="true">
      <Icon size={18} strokeWidth={2} />
    </span>
  );
}
