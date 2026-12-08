import { useId } from "react";
import styles from "./SectionUnavailableArt.module.css";

/**
 * Decorative scene for a console section whose data did not arrive, in the
 * same one-colour sketch style as the 404 and access-check scenes: primary
 * blue lines on a pale blue tint. The round character from the family stands
 * beside the section's own cabinet — the bottom drawer tried, its handle
 * pulled, and nothing given — so "this part will not open" reads before a
 * word is read. The tone stays calm: no alarm, no warning mark, no red. It
 * carries no information, so screen readers skip it.
 */
export function SectionUnavailableArt() {
  const uid = useId();
  const filterId = `${uid}-sketch`;
  return (
    <svg className={styles.art} viewBox="0 48 320 228" aria-hidden="true" focusable="false">
      <defs>
        <filter id={filterId} x="-5%" y="-5%" width="110%" height="110%">
          <feTurbulence type="fractalNoise" baseFrequency="0.04" numOctaves="2" seed="41" />
          <feDisplacementMap in="SourceGraphic" scale="4" />
        </filter>
      </defs>

      <g filter={`url(#${filterId})`}>
        {/* Ground shadow */}
        <path className={styles.tint} d="M26 244q70-10 136 0t132 0q-58 13-134 12t-134-12z" />

        {/* The section's cabinet: one drawer shut, and the one below it
            pulled a finger's width and stuck there — its handle tried, its
            slot still open. */}
        <rect className={styles.tint} x="196" y="66" width="100" height="176" rx="8" />
        <rect className={styles.tint} x="206" y="76" width="80" height="76" rx="5" />
        <rect className={styles.solid} x="230" y="110" width="32" height="7" rx="3.5" />
        <rect className={styles.tint} x="206" y="164" width="80" height="84" rx="5" />
        <rect className={styles.solid} x="230" y="200" width="32" height="7" rx="3.5" />

        {/* Character, the same round body as the 404 scene */}
        <path
          className={styles.tint}
          d="M30 234C14 188 28 140 72 131c46-10 80 18 81 60c1 40-13 58-50 59c-41 1-60-4-73-16z"
        />
        <rect className={styles.solid} x="44" y="246" width="26" height="13" rx="6.5" />
        <rect className={styles.solid} x="92" y="246" width="26" height="13" rx="6.5" />

        {/* Face: patient, brows up, mouth level */}
        <circle className={styles.solid} cx="72" cy="176" r="6.5" />
        <circle className={styles.solid} cx="106" cy="176" r="6.5" />
        <path className={styles.thin} d="M62 161q9-6 18-2" />
        <path className={styles.thin} d="M98 159q9-5 18 2" />
        <path className={styles.thin} d="M82 204q8 5 16 0" />
        <circle className={styles.tint} cx="54" cy="194" r="4" />
        <circle className={styles.tint} cx="124" cy="194" r="4" />

        {/* Arm reaching for the handle */}
        <path className={styles.arm} d="M140 198q24 6 40 2" />
        <circle className={styles.solid} cx="182" cy="199" r="8" />
      </g>
    </svg>
  );
}
