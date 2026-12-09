import { useId } from "react";
import styles from "./RecoveryArt.module.css";

/**
 * Hero art for the app-wide recovery screen (2026-12-09). It belongs to the
 * same family as the 404 and access-check scenes: primary blue line work on
 * pale tint, and the recurring round character drawn from that scene's own
 * body path, eyes, feet and 12-weight arm, scaled as a group so the weights
 * stay in proportion.
 *
 * The scene is deliberately small: the character is calmly holding the page
 * that stopped. One sheet, in hand, nothing in the air and nothing leaving the
 * frame — the picture must not read as "your work is flying away", and the
 * heading and buttons already say what happened and what to do. Restraint is
 * the point: this renders at about 300px wide above a 560px card.
 *
 * Deliberately neutral: a sheet of paper, not a payslip, because this boundary
 * serves the public pages as well as the console. It carries no information, so
 * screen readers skip it. It is code, not a bitmap: it takes the design tokens,
 * stays sharp at any zoom, and costs nothing to load on a screen that may
 * already be having a bad time.
 *
 * Provenance (2026-12-09): the comp was generated in Stitch project
 * "Fenzit — App-wide Recovery States" (2563710429191305991) after a web scan
 * of error-page illustration ideas, then critiqued with Impeccable. The
 * critique rejected the first comp — sheets drifting away from a floating
 * refresh arrow read as "your work is flying away" — and this drawing answers
 * it: one sheet, in hand, nothing leaving the frame.
 */
export function RecoveryArt() {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const filterId = `recovery-sketch-${uid}`;
  return (
    <svg className={styles.art} viewBox="0 0 280 170" aria-hidden="true" focusable="false">
      <defs>
        <filter id={filterId} x="-5%" y="-5%" width="110%" height="110%">
          <feTurbulence type="fractalNoise" baseFrequency="0.04" numOctaves="2" seed="9" />
          <feDisplacementMap in="SourceGraphic" scale="1.6" />
        </filter>
      </defs>

      <g filter={`url(#${filterId})`}>
        {/* One ground for one scene. */}
        <path className={styles.thin} d="M46 152q56 7 112 0" />

        {/* The 404 character, scaled as one group so every weight stays true. */}
        <g className={styles.scaled} transform="translate(8 -16) scale(0.5)">
          <path
            className={styles.tint}
            d="M96 300C70 230 88 150 160 136c76-14 132 30 134 100 2 66-22 96-82 98-66 2-96-8-116-34z"
          />
          <circle className={styles.solid} cx="160" cy="210" r="9" />
          <circle className={styles.solid} cx="216" cy="210" r="9" />
          <path className={styles.thin} d="M164 252q12-2 24 0" />
          <rect className={styles.solid} x="116" y="318" width="34" height="18" rx="9" />
          <rect className={styles.solid} x="188" y="318" width="34" height="18" rx="9" />
          {/* The arm, ending in the family's filled hand — it holds the sheet. */}
          <path className={styles.arm} d="M292 238q52-20 84-26" />
          <circle className={styles.solid} cx="376" cy="212" r="11" />
        </g>

        {/* The sheet that stopped, still in hand. */}
        <g transform="rotate(-7 216 62)">
          <rect className={styles.tint} x="184" y="44" width="64" height="34" rx="3" />
          <path className={styles.thin} d="M195 54h30" />
          <path className={styles.thin} d="M195 63h40" />
          <path className={styles.thin} d="M195 72h22" />
        </g>
      </g>
    </svg>
  );
}
