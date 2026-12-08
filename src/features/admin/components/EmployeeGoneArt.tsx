import { useId } from "react";
import styles from "./EmployeeGoneArt.module.css";

/**
 * Decorative scene for the employee profile's two dead ends — a stale id, or a
 * read that failed — in the same one-colour sketch style as the 404 scene:
 * primary blue lines on a pale blue tint. The round character from the family
 * stands beside the crew board on the wall, where the bottom slot holds
 * nothing but the dashed outline of the person who used to be on it. The
 * missing record reads before a word is read, and the same drawing serves a
 * failure, where the record is there but could not be fetched. It carries no
 * information, so screen readers skip it.
 */
export function EmployeeGoneArt() {
  const uid = useId();
  const filterId = `${uid}-sketch`;
  return (
    <svg className={styles.art} viewBox="0 0 340 300" aria-hidden="true" focusable="false">
      <defs>
        <filter id={filterId} x="-5%" y="-5%" width="110%" height="110%">
          <feTurbulence type="fractalNoise" baseFrequency="0.04" numOctaves="2" seed="23" />
          <feDisplacementMap in="SourceGraphic" scale="4" />
        </filter>
      </defs>

      <g filter={`url(#${filterId})`}>
        {/* Ground shadow */}
        <path className={styles.tint} d="M22 272q70-10 148 0t148 0q-62 14-148 12t-148-12z" />

        {/* The crew board, pinned a touch crooked */}
        <g transform="rotate(-3 262 150)">
          <rect className={styles.tint} x="192" y="52" width="136" height="194" rx="12" />
          <path className={styles.thin} d="M204 86h112" />
          <circle className={styles.solid} cx="208" cy="70" r="3.5" />
          <circle className={styles.solid} cx="219" cy="70" r="3.5" />

          {/* Three slots still hold their person */}
          <rect className={styles.tint} x="204" y="104" width="52" height="58" rx="7" />
          <circle className={styles.solid} cx="230" cy="125" r="8" />
          <path className={styles.thin} d="M214 154q16-18 32 0" />

          <rect className={styles.tint} x="264" y="104" width="52" height="58" rx="7" />
          <circle className={styles.solid} cx="290" cy="125" r="8" />
          <path className={styles.thin} d="M274 154q16-18 32 0" />

          <rect className={styles.tint} x="264" y="170" width="52" height="58" rx="7" />
          <circle className={styles.solid} cx="290" cy="191" r="8" />
          <path className={styles.thin} d="M274 220q16-18 32 0" />

          {/* The fourth is empty: only the dashed shape of who was there */}
          <rect className={styles.ghost} x="204" y="170" width="52" height="58" rx="7" />
          <circle className={styles.ghost} cx="230" cy="191" r="8" />
          <path className={styles.ghost} d="M214 220q16-18 32 0" />
        </g>

        {/* Character, the same round body as the 404 scene */}
        <path
          className={styles.tint}
          d="M27 240C7.5 187.5 21 127.5 75 117c57-10.5 99 22.5 100.5 75c1.5 49.5-16.5 72-61.5 73.5c-49.5 1.5-72-6-87-25.5z"
        />
        <rect className={styles.solid} x="42" y="253.5" width="25.5" height="13.5" rx="6.75" />
        <rect className={styles.solid} x="96" y="253.5" width="25.5" height="13.5" rx="6.75" />

        {/* Face: puzzled, brows up, mouth open */}
        <circle className={styles.solid} cx="75" cy="172.5" r="7" />
        <circle className={styles.solid} cx="117" cy="172.5" r="7" />
        <path className={styles.thin} d="M64 156q10-7 21-2" />
        <path className={styles.thin} d="M108 154q10-5 20 2" />
        <circle className={styles.solid} cx="88" cy="207" r="3.5" />
        <circle className={styles.tint} cx="61.5" cy="196" r="4" />
        <circle className={styles.tint} cx="130.5" cy="196" r="4" />

        {/* Arm reaching for the empty slot */}
        <path className={styles.arm} d="M152 194q22-8 38-5" />
        <circle className={styles.solid} cx="193" cy="188" r="8" />
      </g>
    </svg>
  );
}
