import { percent } from "../playFormat";
import styles from "./Gauge.module.css";

/**
 * A half-ring gauge for a rate against Play's bad-behaviour line. The scale
 * runs to twice the threshold, so the line sits at the top of the arc; the
 * arc sweeps in on mount. The text reading is the accessible value.
 */
export function Gauge({
  label,
  hint,
  value,
  threshold,
}: {
  label: string;
  hint: string;
  value: number | null;
  threshold: number;
}) {
  const over = value !== null && value > threshold;
  const share = value === null ? 0 : Math.min(value / (threshold * 2), 1);
  // Arc length of the half ring below (radius 40): π × 40.
  const LENGTH = 125.66;
  return (
    <div className={over ? styles.tileBad : styles.tile}>
      <div className={styles.top}>
        <span className={styles.label}>{label}</span>
        <span className={over ? styles.badgeBad : value === null ? styles.badgeNone : styles.badge}>
          {value === null ? "No data" : over ? "Over threshold" : "Healthy"}
        </span>
      </div>
      <div className={styles.dial}>
        <svg viewBox="0 0 100 56" className={styles.svg} aria-hidden="true" focusable="false">
          <path d="M10 50 A40 40 0 0 1 90 50" className={styles.rail} pathLength={LENGTH} />
          <path
            d="M10 50 A40 40 0 0 1 90 50"
            className={styles.arc}
            pathLength={LENGTH}
            style={{ ["--dash" as string]: `${share * LENGTH}` }}
          />
          <path d="M50 4 L50 16" className={styles.marker} />
        </svg>
        <span className={styles.value}>{percent(value)}</span>
      </div>
      <p className={styles.hint}>
        {hint}. Play flags apps above {percent(threshold)}.
      </p>
    </div>
  );
}
