import { useId } from "react";
import styles from "./HistoryArt.module.css";

/**
 * The faint banner beside the History heading: a stack of salary slips on the
 * left, then one line running through the months — a month card, a clock, and
 * a closed month — which is exactly what this card lists. Drawn in the
 * console's single blue at watermark strength, wide enough to fill the header
 * instead of leaving it blank. Screen readers skip it; the table carries the
 * meaning.
 */
export function HistoryArt() {
  const uid = useId();
  const filterId = `${uid}-sketch`;
  return (
    <span className={styles.art} aria-hidden="true">
      <svg viewBox="0 0 1200 100" focusable="false" preserveAspectRatio="xMidYMid meet">
        <defs>
          <filter id={filterId} x="-5%" y="-5%" width="110%" height="110%">
            <feTurbulence type="fractalNoise" baseFrequency="0.04" numOctaves="2" seed="4" />
            <feDisplacementMap in="SourceGraphic" scale="3.5" />
          </filter>
        </defs>

        <g filter={`url(#${filterId})`}>
          {/* Two slips, the front one ruled: where every row here began. */}
          <g transform="rotate(-7 56 52)">
            <rect className={styles.tint} x="12" y="14" width="62" height="76" rx="7" />
          </g>
          <g transform="rotate(4 76 50)">
            <rect className={styles.tint} x="28" y="10" width="64" height="80" rx="7" />
            <path className={styles.line} d="M42 30h42" />
            <path className={styles.line} d="M42 42h42" />
            <path className={styles.line} d="M42 54h26" />
            <rect className={styles.tint} x="42" y="64" width="40" height="12" rx="4" />
          </g>

          {/* The history itself: one line through the months. */}
          <path
            className={styles.line}
            d="M118 58c90-5 180-5 270 0s180 5 270 0 180-5 270 0 140-5 190 0"
          />
          <path className={styles.head} d="M1140 52l12 6-12 6" />

          {/* A month, standing on the line. */}
          <circle className={styles.solid} cx="300" cy="58" r="5" />
          <g transform="rotate(-3 316 38)">
            <rect className={styles.tint} x="288" y="20" width="56" height="42" rx="7" />
            <path className={styles.line} d="M288 34h56" />
            <path className={styles.line} d="M300 10v16" />
            <path className={styles.line} d="M332 10v16" />
            <path className={styles.line} d="M300 46h18" />
          </g>

          {/* The clock: when each run happened. */}
          <circle className={styles.solid} cx="640" cy="58" r="5" />
          <circle className={styles.tint} cx="640" cy="38" r="15" />
          <path className={styles.line} d="M640 30v9l6 4" />

          {/* A month already closed. */}
          <circle className={styles.solid} cx="920" cy="58" r="5" />
          <path className={styles.line} d="M929 64v-4a9 9 0 0 0-18 0v4" />
          <rect className={styles.tint} x="913" y="64" width="32" height="24" rx="5" />
          <circle className={styles.solid} cx="929" cy="74" r="2.5" />

          {/* And a month checked off. */}
          <circle className={styles.solid} cx="1100" cy="58" r="5" />
          <circle className={styles.tint} cx="1100" cy="30" r="14" />
          <path className={styles.head} d="M1093 30l5 6 10-12" />
        </g>
      </svg>
    </span>
  );
}
