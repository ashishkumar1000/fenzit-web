import { useId } from "react";
import styles from "./ListEmptyArt.module.css";

/**
 * Decorative scene for a console list with nothing in it yet, drawn in the
 * same one-colour sketch style as the 404 and access-check arts: primary blue
 * lines on a pale blue tint. The round character from those scenes peeks over
 * a stack of blank list rows and rests one hand on its edge, as if about to
 * write the first entry. The rows carry only placeholder dots and strokes —
 * no words — so the idea reads at a glance. It carries no information, so
 * screen readers skip it.
 */
export function ListEmptyArt() {
  const uid = useId();
  const filterId = `${uid}-sketch`;
  return (
    <svg className={styles.art} viewBox="0 0 340 300" aria-hidden="true" focusable="false">
      <defs>
        <filter id={filterId} x="-5%" y="-5%" width="110%" height="110%">
          <feTurbulence type="fractalNoise" baseFrequency="0.04" numOctaves="2" seed="13" />
          <feDisplacementMap in="SourceGraphic" scale="4" />
        </filter>
      </defs>

      <g filter={`url(#${filterId})`}>
        {/* Ground shadow */}
        <path className={styles.tint} d="M40 286q70-14 150 0t112 0q-60 15-132 13T40 286z" />

        {/* Character, peeking from behind the list
            (its right edge tucks under the front sheet) */}
        <path
          className={styles.tint}
          d="M34 278c-18-92 0-152 52-166 46-12 80 8 80 50 0 32-18 50-38 66-12 12-20 28-22 50z"
        />
        <circle className={styles.solid} cx="78" cy="158" r="8" />
        <circle className={styles.solid} cx="116" cy="158" r="8" />
        <path className={styles.thin} d="M67 138q11-8 22-3" />
        <path className={styles.thin} d="M105 135q11-5 22 3" />
        <path className={styles.thin} d="M82 186q16 12 32 0" />
        <circle className={styles.tint} cx="54" cy="180" r="6" />
        <circle className={styles.tint} cx="136" cy="178" r="6" />

        {/* The blank list: two sheets behind the front one */}
        <rect
          className={styles.thin}
          x="158"
          y="110"
          width="158"
          height="166"
          rx="12"
          transform="rotate(3 237 193)"
        />
        <rect className={styles.thin} x="153" y="115" width="160" height="168" rx="12" />
        <rect className={styles.tint} x="146" y="120" width="162" height="168" rx="12" />

        {/* Three rows, empty: a placeholder dot and a placeholder line each */}
        <rect className={styles.thin} x="164" y="140" width="126" height="36" rx="8" />
        <circle className={styles.solid} cx="182" cy="158" r="4" />
        <path className={styles.thin} d="M196 158h58" />

        <rect className={styles.thin} x="164" y="189" width="126" height="36" rx="8" />
        <circle className={styles.solid} cx="182" cy="207" r="4" />
        <path className={styles.thin} d="M196 207h44" />

        <rect className={styles.thin} x="164" y="238" width="126" height="36" rx="8" />
        <circle className={styles.solid} cx="182" cy="256" r="4" />
        <path className={styles.thin} d="M196 256h64" />

        {/* Arm reaching out to the blank list, hand on its edge */}
        <path className={styles.arm} d="M130 238q10-24 22-32" />
        <circle className={styles.solid} cx="158" cy="202" r="9" />

        {/* One small speck, the only mark on the page */}
        <circle className={styles.tint} cx="306" cy="78" r="6" />
      </g>
    </svg>
  );
}
