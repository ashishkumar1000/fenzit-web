import { useId } from "react";
import styles from "./RerunArt.module.css";

/**
 * Decorative scene for the re-run question, in the console's one-colour
 * sketch style: a salary slip with a fresh sheet already sliding over it, and
 * a calculator at hand. The refresh badge on the slip says "calculated again"
 * without printing any figure — nothing here should read as a real amount.
 * Screen readers skip the drawing; the dialog's words carry the meaning.
 */
export function RerunArt() {
  const uid = useId();
  const filterId = `${uid}-sketch`;
  return (
    <svg className={styles.art} viewBox="0 0 340 300" aria-hidden="true" focusable="false">
      <defs>
        <filter id={filterId} x="-5%" y="-5%" width="110%" height="110%">
          <feTurbulence type="fractalNoise" baseFrequency="0.04" numOctaves="2" seed="7" />
          <feDisplacementMap in="SourceGraphic" scale="4" />
        </filter>
      </defs>

      <g filter={`url(#${filterId})`}>
        {/* Ground shadow */}
        <path className={styles.tint} d="M18 276q76-14 155 0t149 0q-66 14-150 12t-154-12z" />

        {/* The sheet underneath, still turned a little */}
        <g transform="rotate(7 168 172)">
          <rect className={styles.tint} x="110" y="62" width="128" height="178" rx="12" />
        </g>

        {/* The fresh slip on top */}
        <g transform="rotate(-4 152 170)">
          <rect className={styles.tint} x="96" y="58" width="128" height="182" rx="12" />
          <rect className={styles.solid} x="114" y="78" width="46" height="10" rx="5" />
          <path className={styles.thin} d="M114 108h92" />
          <path className={styles.thin} d="M114 126h92" />
          <path className={styles.thin} d="M114 144h70" />
          <path className={styles.thin} d="M114 162h92" />
          <rect className={styles.tint} x="114" y="190" width="92" height="30" rx="7" />
          <path className={styles.thin} d="M126 205h42" />
        </g>

        {/* The refresh badge — the whole point of the question */}
        <circle className={styles.solid} cx="228" cy="88" r="28" />
        <path className={styles.glyph} d="M216 90a12 12 0 1 1 7 11" />
        <path className={styles.glyphHead} d="M215 76v9h9" />

        {/* Calculator, at hand */}
        <g transform="rotate(6 268 226)">
          <rect className={styles.tint} x="224" y="168" width="86" height="106" rx="12" />
          <rect className={styles.thin} x="236" y="180" width="62" height="22" rx="4" />
          <circle className={styles.solid} cx="243" cy="216" r="4" />
          <circle className={styles.solid} cx="267" cy="216" r="4" />
          <circle className={styles.solid} cx="291" cy="216" r="4" />
          <circle className={styles.solid} cx="243" cy="236" r="4" />
          <circle className={styles.solid} cx="267" cy="236" r="4" />
          <circle className={styles.solid} cx="291" cy="236" r="4" />
          <circle className={styles.solid} cx="243" cy="256" r="4" />
          <circle className={styles.solid} cx="267" cy="256" r="4" />
          <circle className={styles.solid} cx="291" cy="256" r="4" />
        </g>
      </g>
    </svg>
  );
}
