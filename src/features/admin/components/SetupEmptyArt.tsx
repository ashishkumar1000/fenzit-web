import { useId } from "react";
import styles from "./SetupEmptyArt.module.css";

/**
 * The console's first-run scene, in the same one-colour sketch style as the
 * 404, access-check and employee-gone drawings: primary blue lines on a pale
 * blue tint. A calm register — a blank page clipped to a board on the desk,
 * nothing written on it yet, and the round character from the family resting
 * a hand on the desk beside it. It reads "nothing here yet, start with the
 * first line", which is what every surface that uses it is asking for. It
 * carries no information, so screen readers skip it.
 */
export function SetupEmptyArt() {
  const uid = useId();
  const filterId = `${uid}-sketch`;
  return (
    <svg className={styles.art} viewBox="0 40 340 260" aria-hidden="true" focusable="false">
      <defs>
        <filter id={filterId} x="-5%" y="-5%" width="110%" height="110%">
          <feTurbulence type="fractalNoise" baseFrequency="0.04" numOctaves="2" seed="41" />
          <feDisplacementMap in="SourceGraphic" scale="4" />
        </filter>
      </defs>

      <g filter={`url(#${filterId})`}>
        {/* Ground shadow */}
        <path className={styles.tint} d="M24 274q74-10 148 0t142 0q-64 14-146 12t-144-12z" />

        {/* Desk, seen from the front */}
        <rect className={styles.tint} x="186" y="190" width="144" height="14" rx="4" />
        <path className={styles.thin} d="M192 204v64M324 204v64M192 252h132" />

        {/* A blank page propped on the desk, its corner turned over */}
        <path className={styles.tint} d="M216 190L222 108H298L304 120V190Z" />
        <path className={styles.thin} d="M298 108v12h6" />
        <path className={styles.thin} d="M228 136h44" strokeDasharray="9 8" />
        <path className={styles.thin} d="M228 160h24" strokeDasharray="9 8" />

        {/* Character, the same round body as the rest of the family */}
        <path
          className={styles.tint}
          d="M22 246C3 196 17 138 71 128c56-10 97 23 98 73c1 47-16 69-60 70c-47 1-70-6-87-25z"
        />
        <rect className={styles.solid} x="36" y="254" width="32" height="16" rx="8" />
        <rect className={styles.solid} x="92" y="254" width="32" height="16" rx="8" />

        {/* Face: calm, a settled smile */}
        <circle className={styles.solid} cx="70" cy="184" r="7" />
        <circle className={styles.solid} cx="118" cy="184" r="7" />
        <path className={styles.thin} d="M80 214q14 10 28 0" />
        <circle className={styles.tint} cx="52" cy="202" r="4.5" />
        <circle className={styles.tint} cx="136" cy="202" r="4.5" />

        {/* A hand resting on the desk, beside the empty page */}
        <path className={styles.arm} d="M154 206q24-4 34-7" />
        <circle className={styles.solid} cx="194" cy="196" r="8" />
      </g>
    </svg>
  );
}
