import { useId } from "react";
import styles from "./JobGoneArt.module.css";

/**
 * Decorative scene for the job detail's two dead ends — a job that is not
 * there (or is not the reader's), or a read that failed — in the same
 * one-colour sketch style as the 404 scene: primary blue lines on a pale blue
 * tint. The round character from the family holds up the job sheet and looks
 * at the row that should be the job: it starts, then trails off into a jagged
 * bite taken out of the sheet's edge, and the torn-off piece lies on the
 * ground. Nothing went missing in transit — the job is simply not on the sheet
 * this reader was given. The same drawing serves a failed read, where the sheet
 * is there but could not be opened. It carries no information, so screen
 * readers skip it.
 */
export function JobGoneArt() {
  const uid = useId();
  const filterId = `${uid}-sketch`;
  return (
    <svg className={styles.art} viewBox="0 0 340 300" aria-hidden="true" focusable="false">
      <defs>
        <filter id={filterId} x="-5%" y="-5%" width="110%" height="110%">
          <feTurbulence type="fractalNoise" baseFrequency="0.04" numOctaves="2" seed="31" />
          <feDisplacementMap in="SourceGraphic" scale="4" />
        </filter>
      </defs>

      <g filter={`url(#${filterId})`}>
        {/* Ground shadow */}
        <path className={styles.tint} d="M22 272q70-10 148 0t148 0q-62 14-148 12t-148-12z" />

        {/* The job sheet, held up, with a ragged bite out of its right edge */}
        <path
          className={styles.tint}
          d="M216 64H312A10 10 0 0 1 322 74V150l-32 5 18 8-26 9 22 9-14 7 32 4v32a10 10 0 0 1-10 10H216a10 10 0 0 1-10-10V74a10 10 0 0 1 10-10z"
        />
        <rect className={styles.solid} x="244" y="52" width="40" height="18" rx="8" />

        {/* The sheet's own heading, then two rows still in place */}
        <path className={styles.thin} d="M222 96h84" />
        <circle className={styles.solid} cx="230" cy="124" r="3" />
        <path className={styles.thin} d="M242 124h64" />
        <circle className={styles.solid} cx="230" cy="150" r="3" />
        <path className={styles.thin} d="M242 150h46" />

        {/* The job's row: it begins, then stops where the tear begins */}
        <circle className={styles.solid} cx="230" cy="178" r="3" />
        <path className={styles.thin} d="M242 178h18" />

        {/* The docket's foot, quiet under the rows */}
        <path className={styles.thin} d="M222 212h52" />

        {/* The piece that came away, now on the ground */}
        <path
          className={styles.tint}
          d="M226 256l20-6l8 5l12-3l-6 11l-20 4z"
          transform="rotate(-6 246 258)"
        />

        {/* Character, the same round body as the 404 scene */}
        <path
          className={styles.tint}
          d="M27 240C7.5 187.5 21 127.5 75 117c57-10.5 99 22.5 100.5 75c1.5 49.5-16.5 72-61.5 73.5c-49.5 1.5-72-6-87-25.5z"
        />
        <rect className={styles.solid} x="42" y="253.5" width="25.5" height="13.5" rx="6.75" />
        <rect className={styles.solid} x="96" y="253.5" width="25.5" height="13.5" rx="6.75" />

        {/* Face: puzzled, looking at the missing row */}
        <circle className={styles.solid} cx="102" cy="170" r="7" />
        <circle className={styles.solid} cx="134" cy="166" r="7" />
        <path className={styles.thin} d="M92 154q11-6 21-1" />
        <path className={styles.thin} d="M124 149q10-5 20 2" />
        <path className={styles.thin} d="M108 192q13-7 26 0" />
        <circle className={styles.tint} cx="86" cy="186" r="4.5" />
        <circle className={styles.tint} cx="152" cy="182" r="4.5" />

        {/* Arm holding the sheet up */}
        <path className={styles.arm} d="M150 204q26 10 46 8" />
        <circle className={styles.solid} cx="200" cy="212" r="8.5" />
      </g>
    </svg>
  );
}
