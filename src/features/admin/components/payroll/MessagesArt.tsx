import { useId } from "react";
import styles from "./MessagesArt.module.css";

/**
 * Decorative scene for the run-messages dialog: two speech bubbles, the front
 * one ruled like a memo, with the info badge that says "a note, not an
 * error". One colour, hand-drawn, no text — it supports the heading, it never
 * competes with the sentences. Screen readers skip it.
 */
export function MessagesArt() {
  const uid = useId();
  const filterId = `${uid}-sketch`;
  return (
    <svg className={styles.art} viewBox="0 0 260 200" aria-hidden="true" focusable="false">
      <defs>
        <filter id={filterId} x="-5%" y="-5%" width="110%" height="110%">
          <feTurbulence type="fractalNoise" baseFrequency="0.04" numOctaves="2" seed="9" />
          <feDisplacementMap in="SourceGraphic" scale="4" />
        </filter>
      </defs>

      <g filter={`url(#${filterId})`}>
        {/* The bubble behind, peeking over the shoulder */}
        <path
          className={styles.tint}
          d="M168 34h62a14 14 0 0 1 14 14v34a14 14 0 0 1-14 14h-20l-12 18 2-18h-32z"
        />

        {/* The memo bubble in front */}
        <path
          className={styles.tint}
          d="M46 40h150a16 16 0 0 1 16 16v74a16 16 0 0 1-16 16h-96l-22 26 4-26H46a16 16 0 0 1-16-16V56a16 16 0 0 1 16-16z"
        />
        <path className={styles.thin} d="M58 72h122" />
        <path className={styles.thin} d="M58 94h122" />
        <path className={styles.thin} d="M58 116h74" />

        {/* The info badge: a note, not a fault */}
        <circle className={styles.solid} cx="200" cy="140" r="26" />
        <circle className={styles.dot} cx="200" cy="128" r="3.5" />
        <path className={styles.glyph} d="M200 138v14" />
      </g>
    </svg>
  );
}
