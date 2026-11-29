import type { PillTone } from "../playFormat";
import styles from "./StatusPill.module.css";

const TONE: Record<PillTone, string> = {
  good: styles.good,
  progress: styles.progress,
  warn: styles.warn,
  bad: styles.bad,
  neutral: styles.neutral,
};

/** A small rounded status label with a dot; the dot pulses while something is live or rolling. */
export function StatusPill({ tone, label }: { tone: PillTone; label: string }) {
  return (
    <span className={TONE[tone]}>
      <span className={tone === "progress" || tone === "good" ? styles.dotLive : styles.dot} />
      {label}
    </span>
  );
}
