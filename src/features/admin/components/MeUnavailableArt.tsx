import { useId } from "react";
import styles from "./MeUnavailableArt.module.css";

/**
 * Decorative scene for the Me section's whole-page failure, in the same
 * one-colour sketch style as the 404 scene: primary blue lines on a pale blue
 * tint. The round character from the family sits beside their phone, one hand
 * resting on its edge. The phone's own details — the portrait and the rows
 * that make it theirs — are still only dashed outlines, so the screen has not
 * opened to them yet. Nothing is crossed out, broken or dropped and the face
 * is settled, so the page reads as "not yet", not "gone": the way back is the
 * retry right above. The phone is the device most employees open this page on.
 * It carries no information, so screen readers skip it.
 */
export function MeUnavailableArt() {
  const uid = useId();
  const filterId = `${uid}-sketch`;
  return (
    <svg className={styles.art} viewBox="0 0 340 300" aria-hidden="true" focusable="false">
      <defs>
        <filter id={filterId} x="-5%" y="-5%" width="110%" height="110%">
          <feTurbulence type="fractalNoise" baseFrequency="0.04" numOctaves="2" seed="41" />
          <feDisplacementMap in="SourceGraphic" scale="4" />
        </filter>
      </defs>

      <g filter={`url(#${filterId})`}>
        {/* Ground shadow */}
        <path className={styles.tint} d="M24 268q66-10 140 0t146 0q-60 14-146 12t-140-12z" />

        {/* The phone, waiting on the desk */}
        <g transform="rotate(-4 254 182)">
          <rect className={styles.tint} x="206" y="106" width="96" height="152" rx="15" />
          <rect className={styles.thin} x="218" y="120" width="72" height="110" rx="7" />
          <path className={styles.thin} d="M245 113h20" />
          <circle className={styles.solid} cx="254" cy="242" r="4.5" />

          {/* The details that have not filled in yet */}
          <circle className={styles.ghost} cx="241" cy="146" r="9" />
          <path className={styles.ghost} d="M256 140h22" />
          <path className={styles.ghost} d="M256 152h14" />
          <path className={styles.ghost} d="M228 178h52" />
          <path className={styles.ghost} d="M228 194h34" />
        </g>

        {/* Character, the same round body as the 404 scene */}
        <path
          className={styles.tint}
          d="M30 236C13 188 26 132 76 122c52-10 90 21 91 70c1 46-15 67-56 68.5c-45 1.5-66-5-81-24.5z"
        />
        <rect className={styles.solid} x="44" y="252" width="24" height="13" rx="6.5" />
        <rect className={styles.solid} x="96" y="252" width="24" height="13" rx="6.5" />

        {/* Face: eyes closed and easy, a small smile */}
        <path className={styles.thin} d="M66 176q9-8 18 0" />
        <path className={styles.thin} d="M106 176q9-8 18 0" />
        <path className={styles.thin} d="M88 204q8 7 16 0" />
        <circle className={styles.tint} cx="58" cy="194" r="4.5" />
        <circle className={styles.tint} cx="132" cy="194" r="4.5" />

        {/* Arm resting on the phone's edge */}
        <path className={styles.arm} d="M148 196q30 14 48 34" />
        <circle className={styles.solid} cx="200" cy="236" r="9" />
      </g>
    </svg>
  );
}
