import { useId } from "react";
import styles from "./ImportBatchGoneArt.module.css";

/**
 * Decorative scene for the batch page's two dead ends — a batch that is not
 * there, or a read that failed — in the same one-colour sketch style as the
 * 404 scene: primary blue lines on a pale blue tint. The round character from
 * the family holds up the import sheet, its rows still listed, while one
 * page drifts free above it. The record is in hand, so the drawing calms the
 * worry that the employees were lost; the same scene serves a failed read,
 * where the batch is there but could not be fetched. It carries no
 * information, so screen readers skip it.
 */
export function ImportBatchGoneArt() {
  const uid = useId();
  const filterId = `${uid}-sketch`;
  return (
    <svg className={styles.art} viewBox="0 0 340 300" aria-hidden="true" focusable="false">
      <defs>
        <filter id={filterId} x="-5%" y="-5%" width="110%" height="110%">
          <feTurbulence type="fractalNoise" baseFrequency="0.04" numOctaves="2" seed="5" />
          <feDisplacementMap in="SourceGraphic" scale="4" />
        </filter>
      </defs>

      <g filter={`url(#${filterId})`}>
        {/* Ground shadow */}
        <path className={styles.tint} d="M22 272q70-10 148 0t150 0q-64 14-150 12t-148-12z" />

        {/* The one page that slipped free, still in the air */}
        <g transform="rotate(-12 284 37)">
          <rect className={styles.tint} x="246" y="10" width="76" height="58" rx="5" />
          <path className={styles.thin} d="M262 32h42" />
          <path className={styles.thin} d="M262 48h28" />
        </g>

        {/* The import sheet, still in hand: every row is listed */}
        <rect className={styles.tint} x="212" y="96" width="108" height="132" rx="10" />
        <rect className={styles.solid} x="248" y="84" width="36" height="16" rx="7" />
        <circle className={styles.solid} cx="224" cy="134" r="3" />
        <circle className={styles.solid} cx="224" cy="158" r="3" />
        <circle className={styles.solid} cx="224" cy="182" r="3" />
        <path className={styles.thin} d="M236 134h68" />
        <path className={styles.thin} d="M236 158h68" />
        <path className={styles.thin} d="M236 182h40" />

        {/* Character, the same round body as the 404 scene */}
        <path
          className={styles.tint}
          d="M27 240C7.5 187.5 21 127.5 75 117c57-10.5 99 22.5 100.5 75c1.5 49.5-16.5 72-61.5 73.5c-49.5 1.5-72-6-87-25.5z"
        />
        <rect className={styles.solid} x="42" y="253.5" width="25.5" height="13.5" rx="6.75" />
        <rect className={styles.solid} x="96" y="253.5" width="25.5" height="13.5" rx="6.75" />

        {/* Face: calm, looking at the sheet */}
        <circle className={styles.solid} cx="100" cy="168" r="7" />
        <circle className={styles.solid} cx="132" cy="164" r="7" />
        <path className={styles.thin} d="M112 194q12 8 24 1" />
        <circle className={styles.tint} cx="84" cy="186" r="4.5" />
        <circle className={styles.tint} cx="150" cy="182" r="4.5" />

        {/* Arm holding the sheet up */}
        <path className={styles.arm} d="M152 206q24 8 42 6" />
        <circle className={styles.solid} cx="202" cy="210" r="8.5" />
      </g>
    </svg>
  );
}
