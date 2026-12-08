import { useId } from "react";
import styles from "./ExtrasEmptyArt.module.css";

/**
 * Decorative scene for the Extra Payments tab's empty month, in the console's
 * one-colour sketch style: primary blue lines on a pale blue tint. The round
 * character sits at a desk with an open ledger whose last line is still
 * unwritten, a calculator, and a jar holding only the dashed outline of the
 * coin that is yet to go in. An empty month, ready for its first entry. It
 * carries no information, so screen readers skip it.
 */
export function ExtrasEmptyArt() {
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

      <g filter={`url(#${filterId})`} transform="translate(0 -22)">
        {/* Ground shadow */}
        <path className={styles.tint} d="M14 286q70-12 156 0t158 0q-70 14-158 12t-156-12z" />

        {/* Character, seated behind the desk */}
        <path
          className={styles.tint}
          d="M18 200C0 146 14 72 70 60c56-12 96 28 98 84 2 50-18 68-60 70-46 2-74-4-90-14z"
        />
        <circle className={styles.solid} cx="78" cy="132" r="7.5" />
        <circle className={styles.solid} cx="124" cy="132" r="7.5" />
        <path className={styles.thin} d="M66 114q11-7 22-2" />
        <path className={styles.thin} d="M116 112q11-5 22 2" />
        <path className={styles.thin} d="M88 158q12 8 24 0" />
        <circle className={styles.tint} cx="56" cy="150" r="5.5" />
        <circle className={styles.tint} cx="146" cy="150" r="5.5" />

        {/* The desk */}
        <rect className={styles.tint} x="145" y="212" width="193" height="18" rx="9" />
        <path className={styles.thin} d="M162 230v54" />
        <path className={styles.thin} d="M322 230v54" />
        <path className={styles.thin} d="M176 266h132" />

        {/* The open ledger, its last line still unwritten */}
        <g transform="rotate(-5 238 173)">
          <rect className={styles.tint} x="200" y="132" width="38" height="82" rx="5" />
          <rect className={styles.tint} x="238" y="132" width="38" height="82" rx="5" />
          <path className={styles.thin} d="M238 132v82" />
          <path className={styles.thin} d="M208 148h22M208 162h22M208 176h22" />
          <path className={styles.ghost} d="M208 190h22" />
          <path className={styles.thin} d="M246 148h22M246 162h22M246 176h22" />
          <path className={styles.ghost} d="M246 190h22" />
        </g>

        {/* The jar, still empty */}
        <g transform="rotate(2 172 186)">
          <rect className={styles.tint} x="150" y="166" width="44" height="46" rx="10" />
          <rect className={styles.tint} x="152" y="156" width="40" height="11" rx="4" />
          <path className={styles.thin} d="M166 161h12" />
          <path className={styles.thin} d="M150 182h44" />
          <circle className={styles.ghost} cx="172" cy="196" r="7.5" />
        </g>

        {/* The calculator, ready for a first sum */}
        <g transform="rotate(5 307 180)">
          <rect className={styles.tint} x="284" y="148" width="46" height="64" rx="7" />
          <rect className={styles.thin} x="292" y="157" width="30" height="14" rx="3" />
          <circle className={styles.solid} cx="293" cy="184" r="3.5" />
          <circle className={styles.solid} cx="307" cy="184" r="3.5" />
          <circle className={styles.solid} cx="321" cy="184" r="3.5" />
          <circle className={styles.solid} cx="293" cy="200" r="3.5" />
          <circle className={styles.solid} cx="307" cy="200" r="3.5" />
          <circle className={styles.solid} cx="321" cy="200" r="3.5" />
        </g>
      </g>
    </svg>
  );
}
