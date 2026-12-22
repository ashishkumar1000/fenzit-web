import styles from "./CctvArt.module.css";

/**
 * CCTV installers: a camera fixed to the wall, and the phone showing the entrance it watches, live.
 * Line art of objects only. Decorative, so hidden from screen readers.
 */
export function CctvArt() {
  return (
    <svg className={styles.art} viewBox="0 0 420 360" aria-hidden="true" focusable="false">
      {/* Wall edge */}
      <path className={styles.open} d="M36 36v288M16 250h20M16 294h20" />

      {/* Wall plate, arm and swivel */}
      <path d="M50 150h40v-20h16v36H50z" />
      <rect x="36" y="128" width="16" height="60" rx="8" />

      {/* Camera: body, sun shield, lens */}
      <rect x="66" y="82" width="120" height="52" rx="12" />
      <path d="M58 82q0-14 14-14h112q14 0 18 14z" />
      <rect x="180" y="88" width="20" height="40" rx="8" />
      <circle className={styles.ink} cx="190" cy="108" r="5" />
      <circle className={styles.ink} cx="84" cy="108" r="4" />

      {/* Signal from the camera to the phone */}
      <path className={styles.open} d="M208 100q6 8 0 16M218 92q12 16 0 32" />

      {/* Phone */}
      <rect x="244" y="56" width="140" height="264" rx="24" />
      <rect x="254" y="82" width="120" height="212" rx="8" />
      <path className={styles.open} d="M298 69h32M296 307h36" />
      <circle className={styles.ink} cx="268" cy="96" r="4" />

      {/* Live view: the entrance and a visitor */}
      <path className={styles.open} d="M266 270V128h96v142M254 270h120" />
      <rect x="278" y="144" width="38" height="126" />
      <circle className={styles.ink} cx="306" cy="208" r="3" />
      <circle cx="340" cy="196" r="12" />
      <path d="M322 270v-36q0-20 18-20t18 20v36z" />

      {/* Ground */}
      <path className={styles.open} d="M16 324h388" />
    </svg>
  );
}
