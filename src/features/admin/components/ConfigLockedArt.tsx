import { useId } from "react";
import styles from "./ConfigLockedArt.module.css";

/**
 * Decorative scene for the staff-only App settings refusal, in the same
 * one-colour sketch style as the 404 art: primary blue lines on a pale blue
 * tint. The round character stands calmly outside a framed, closed door that
 * carries a staff badge and a padlock — the door is the explanation, and the
 * character says "not for me, and that is fine". Nothing here is information,
 * so screen readers skip it.
 */
export function ConfigLockedArt() {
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
        <path className={styles.tint} d="M24 266q76-10 146 0t146 0q-66 12-148 10t-144-10z" />

        {/* Doorway: lintel, jamb and threshold around a closed staff door */}
        <rect className={styles.solid} x="14" y="24" width="176" height="12" rx="4" />
        <rect className={styles.tint} x="18" y="36" width="12" height="230" rx="4" />
        <rect className={styles.tint} x="30" y="36" width="142" height="228" rx="3" />
        <rect className={styles.solid} x="16" y="262" width="170" height="8" rx="4" />
        <rect className={styles.thin} x="46" y="56" width="96" height="68" rx="4" />
        <rect className={styles.thin} x="46" y="142" width="96" height="104" rx="4" />

        {/* Staff badge on the upper panel */}
        <path className={styles.thin} d="M94 60l21 8v23c0 13-9 22-21 27-12-5-21-14-21-27V68z" />
        <circle className={styles.solid} cx="94" cy="80" r="4.5" />
        <path className={styles.solid} d="M84 97c0-7 4.5-11 10-11s10 4 10 11z" />

        {/* Handle-side padlock: the door is locked */}
        <path className={styles.thin} d="M151 162v-6a7.5 7.5 0 0 1 15 0v6" />
        <rect className={styles.tint} x="146" y="162" width="24" height="30" rx="5" />
        <circle className={styles.solid} cx="158" cy="174" r="4" />
        <path className={styles.thin} d="M158 178v7" />

        {/* Character: calm, outside */}
        <path
          className={styles.tint}
          d="M212 266c-18-34-16-90 16-112 30-20 74-14 94 14 16 22 12 62-10 84-20 20-66 22-100 14z"
        />
        <rect className={styles.solid} x="248" y="258" width="28" height="14" rx="7" />
        <rect className={styles.solid} x="294" y="258" width="28" height="14" rx="7" />

        {/* Face: unbothered */}
        <circle className={styles.solid} cx="260" cy="198" r="5.5" />
        <circle className={styles.solid} cx="298" cy="198" r="5.5" />
        <path className={styles.thin} d="M270 220q9 6 18 0" />
        <circle className={styles.tint} cx="242" cy="214" r="4.5" />
        <circle className={styles.tint} cx="316" cy="214" r="4.5" />
      </g>
    </svg>
  );
}
