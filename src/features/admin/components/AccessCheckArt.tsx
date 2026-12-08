import { useId } from "react";
import styles from "./AccessCheckArt.module.css";

/**
 * Decorative scene for the console's "access check failed" state, in the
 * same one-colour sketch style as the 404 art: primary blue lines on a pale
 * blue tint. The round character from the 404 scene sits with a phone whose
 * signal is gone — a loose plug on the floor, no-signal arcs, and a crossed
 * -out cloud in a thought bubble — so the cause reads instantly without a
 * single word. It carries no information, so screen readers skip it.
 */
export function AccessCheckArt() {
  const uid = useId();
  const filterId = `${uid}-sketch`;
  return (
    <svg className={styles.art} viewBox="70 20 340 330" aria-hidden="true" focusable="false">
      <defs>
        <filter id={filterId} x="-5%" y="-5%" width="110%" height="110%">
          <feTurbulence type="fractalNoise" baseFrequency="0.04" numOctaves="2" seed="7" />
          <feDisplacementMap in="SourceGraphic" scale="4" />
        </filter>
      </defs>

      <g filter={`url(#${filterId})`}>
        {/* Ground shadow */}
        <path className={styles.tint} d="M90 332q70-14 160 0t130 0q-70 16-140 14t-150-14z" />

        {/* The lost signal */}
        <path className={styles.thin} d="M325 150q26-18 52 0" />
        <path className={styles.thin} d="M317 138q34-24 68 0" />
        <path className={styles.thin} d="M309 126q42-30 84 0" />
        <path className={styles.thin} d="M340 102l22 18M362 102l-22 18" />

        {/* Phone */}
        <rect className={styles.tint} x="318" y="170" width="66" height="122" rx="12" />
        <rect className={styles.thin} x="327" y="182" width="48" height="86" rx="5" />
        <path className={styles.thin} d="M340 178h22" />
        <circle className={styles.solid} cx="351" cy="280" r="4" />

        {/* Unplugged cable and plug */}
        <path className={styles.thin} d="M351 292q2 22-22 22q-20 0-28-8" />
        <rect
          className={styles.tint}
          x="298"
          y="302"
          width="20"
          height="12"
          rx="3"
          transform="rotate(-14 308 308)"
        />
        <path className={styles.thin} d="M294 304l-7-2M292 313l-7 2" />

        {/* Character */}
        <path
          className={styles.tint}
          d="M96 300C70 230 88 150 160 136c76-14 132 30 134 100 2 66-22 96-82 98-66 2-96-8-116-34z"
        />
        <rect className={styles.solid} x="116" y="318" width="34" height="18" rx="9" />
        <rect className={styles.solid} x="188" y="318" width="34" height="18" rx="9" />

        {/* Face: puzzled */}
        <circle className={styles.solid} cx="160" cy="210" r="9" />
        <circle className={styles.solid} cx="216" cy="210" r="9" />
        <path className={styles.thin} d="M150 190q10-7 20-2" />
        <path className={styles.thin} d="M206 188q10-5 20 2" />
        <circle className={styles.tint} cx="192" cy="252" r="5" />
        <circle className={styles.tint} cx="142" cy="236" r="6" />
        <circle className={styles.tint} cx="234" cy="236" r="6" />

        {/* Sweat drop */}
        <path className={styles.thin} d="M250 178q7 9 0 14q-7-5 0-14" />

        {/* Arm reaching for the dead phone */}
        <path className={styles.arm} d="M238 236q38 4 66-10" />
        <circle className={styles.solid} cx="308" cy="224" r="11" />

        {/* Crossed-out cloud in a thought bubble */}
        <path
          className={styles.thin}
          d="M164 96q-14 2-16-10q-2-10 10-13q2-12 16-12q12 0 16 10q14-1 15 11q1 11-12 13q-12 2-29 1z"
        />
        <path className={styles.thin} d="M162 58l40 34" />
        <circle className={styles.solid} cx="156" cy="108" r="2.5" />
        <circle className={styles.solid} cx="150" cy="118" r="1.8" />
      </g>
    </svg>
  );
}
