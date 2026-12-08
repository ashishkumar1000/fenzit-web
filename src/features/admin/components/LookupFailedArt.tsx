import { useId } from "react";
import styles from "./LookupFailedArt.module.css";

/**
 * Decorative drawing for the shared "lookup failed" notice: a round character
 * peers through a magnifier at a record card that has nothing on it. Hand-drawn
 * on a 340×250 grid in the console's one-colour sketch style, primary blue on
 * the pale tint of the same hue. It carries no information, so screen readers
 * skip it; the sentence beside it does the work.
 */
export function LookupFailedArt() {
  const uid = useId();
  const filterId = `${uid}-sketch`;
  return (
    <svg className={styles.art} viewBox="0 0 340 250" aria-hidden="true" focusable="false">
      <defs>
        <filter id={filterId} x="-5%" y="-5%" width="110%" height="110%">
          <feTurbulence type="fractalNoise" baseFrequency="0.04" numOctaves="2" seed="11" />
          <feDisplacementMap in="SourceGraphic" scale="4" />
        </filter>
      </defs>

      <g filter={`url(#${filterId})`}>
        {/* Ground shadow */}
        <path className={styles.tint} d="M32 210q70-12 140 0t112 0q-58 16-126 14t-126-14z" />

        {/* The record card, blank */}
        <rect className={styles.tint} x="146" y="98" width="184" height="118" rx="14" />
        <rect className={styles.thin} x="158" y="110" width="160" height="94" rx="10" />

        {/* The magnifier over it: the glass shows nothing */}
        <circle className={styles.tint} cx="196" cy="137" r="46" />
        <circle className={styles.thin} cx="196" cy="137" r="37" />
        <path className={styles.thin} d="M172 116a37 37 0 0 0-9 15" />
        <path className={styles.arm} d="M229 170l26 26" />

        {/* The character, leaning in to look */}
        <g transform="translate(-10 0)">
          <path
            className={styles.tint}
            d="M44 204C30 160 40 116 86 108c46-8 70 24 70 64 0 28-12 42-42 42-26 0-50-4-70-10z"
          />
          <rect className={styles.solid} x="60" y="206" width="28" height="16" rx="8" />
          <rect className={styles.solid} x="100" y="206" width="28" height="16" rx="8" />

          {/* Face: peering, one brow up */}
          <circle className={styles.solid} cx="80" cy="150" r="8" />
          <circle className={styles.solid} cx="118" cy="150" r="8" />
          <path className={styles.thin} d="M68 132q12-9 24-3" />
          <path className={styles.thin} d="M106 129q12-6 24 3" />
          <circle className={styles.tint} cx="98" cy="174" r="5" />
          <circle className={styles.tint} cx="56" cy="166" r="6" />
          <circle className={styles.tint} cx="134" cy="162" r="5" />
        </g>

        {/* Small plus marks and dots, for texture */}
        <path className={styles.thin} d="M28 68h10M33 63v10" />
        <path className={styles.thin} d="M300 42h8M304 38v8" />
        <circle className={styles.solid} cx="24" cy="126" r="2.5" />
        <circle className={styles.solid} cx="318" cy="78" r="2.5" />
      </g>
    </svg>
  );
}
