import { useId } from "react";
import styles from "./RunFailedArt.module.css";

/**
 * Decorative scene for the failed salary calculation, in the console's
 * one-colour sketch style: the round character sits beside a calculator whose
 * receipt has stopped partway, one loose page lying on the floor beneath its
 * hand. Nothing on it is a figure — the printed lines carry no amounts and no
 * total is crossed out — so the picture says "this stopped", not "the pay is
 * wrong". The card above keeps the words and the retry; screen readers skip
 * the drawing.
 */
export function RunFailedArt() {
  const uid = useId();
  const filterId = `${uid}-sketch`;
  return (
    <svg className={styles.art} viewBox="0 0 340 300" aria-hidden="true" focusable="false">
      <defs>
        <filter id={filterId} x="-5%" y="-5%" width="110%" height="110%">
          <feTurbulence type="fractalNoise" baseFrequency="0.04" numOctaves="2" seed="11" />
          <feDisplacementMap in="SourceGraphic" scale="4" />
        </filter>
      </defs>

      <g filter={`url(#${filterId})`}>
        {/* Ground shadow */}
        <path className={styles.tint} d="M20 274q62-12 152 0t148 0q-64 14-148 12t-152-12z" />

        {/* Character, seated and waiting */}
        <path
          className={styles.tint}
          d="M32 246C12 194 26 138 86 126c60-12 106 22 108 78 2 46-18 66-68 68-46 2-76-4-94-26z"
        />
        <rect className={styles.solid} x="42" y="256" width="32" height="16" rx="8" />
        <rect className={styles.solid} x="114" y="256" width="32" height="16" rx="8" />
        <circle className={styles.solid} cx="80" cy="176" r="8" />
        <circle className={styles.solid} cx="128" cy="176" r="8" />
        <path className={styles.thin} d="M98 206h16" />
        <circle className={styles.tint} cx="58" cy="196" r="5" />
        <circle className={styles.tint} cx="150" cy="196" r="5" />

        {/* The receipt, stopped partway out of the calculator */}
        <path className={styles.tint} d="M236 152v-44l8-6 8 6 8-6 8 6 8-6 9 6v44z" />
        <path className={styles.thin} d="M245 124h28" />
        <path className={styles.thin} d="M245 134h20" />
        <path className={styles.dash} d="M241 146h36" />

        {/* Calculator, its screen blank */}
        <g transform="rotate(-4 258 208)">
          <rect className={styles.tint} x="212" y="148" width="92" height="112" rx="10" />
          <rect className={styles.thin} x="226" y="160" width="64" height="22" rx="4" />
          <circle className={styles.solid} cx="232" cy="198" r="4" />
          <circle className={styles.solid} cx="258" cy="198" r="4" />
          <circle className={styles.solid} cx="284" cy="198" r="4" />
          <circle className={styles.solid} cx="232" cy="218" r="4" />
          <circle className={styles.solid} cx="258" cy="218" r="4" />
          <circle className={styles.solid} cx="284" cy="218" r="4" />
          <circle className={styles.solid} cx="232" cy="238" r="4" />
          <circle className={styles.solid} cx="258" cy="238" r="4" />
          <circle className={styles.solid} cx="284" cy="238" r="4" />
        </g>

        {/* The loose page, on the floor under the character's hand */}
        <g transform="rotate(7 177 268)">
          <rect className={styles.tint} x="148" y="252" width="58" height="34" rx="4" />
          <path className={styles.thin} d="M190 252v10h16" />
          <path className={styles.thin} d="M158 264h28" />
          <path className={styles.thin} d="M158 274h16" />
        </g>

        {/* Arm reaching for the page */}
        <path className={styles.arm} d="M152 212q26 8 38 24" />
        <circle className={styles.solid} cx="192" cy="240" r="9" />
      </g>
    </svg>
  );
}
