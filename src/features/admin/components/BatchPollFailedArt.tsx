import { useId } from "react";
import styles from "./BatchPollFailedArt.module.css";

/**
 * Decorative scene for the running import's lost poll, in the console's
 * one-colour sketch style: primary blue lines on a pale blue tint. The round
 * character from the family holds up its phone, the batch's progress bar on the
 * screen, and the signal it sends is broken at the top — the check went out and
 * did not land, with one small dot adrift above the gap. Nothing is wrong with
 * the import, only with hearing about it, so the face stays calm and the
 * picture says "ask again", not "this failed". It carries no information, so
 * screen readers skip it.
 */
export function BatchPollFailedArt() {
  const uid = useId();
  const filterId = `${uid}-sketch`;
  return (
    <svg className={styles.art} viewBox="0 0 340 300" aria-hidden="true" focusable="false">
      <defs>
        <filter id={filterId} x="-5%" y="-5%" width="110%" height="110%">
          <feTurbulence type="fractalNoise" baseFrequency="0.04" numOctaves="2" seed="11" />
          <feDisplacementMap in="SourceGraphic" scale="4" />
        </filter>
      </defs>

      <g filter={`url(#${filterId})`}>
        {/* Ground shadow */}
        <path className={styles.tint} d="M22 272q70-10 148 0t150 0q-64 14-150 12t-148-12z" />

        {/* Signal: two rings still reach, the outer one is broken at the top */}
        <path className={styles.thin} d="M230.7 49.1A20 20 0 0 1 261.3 49.1" />
        <path className={styles.thin} d="M220 40.1A34 34 0 0 1 272 40.1" />
        <path className={styles.thin} d="M209.2 31.1A48 48 0 0 1 237.7 14.7" />
        <path className={styles.thin} d="M254.3 14.7A48 48 0 0 1 282.8 31.1" />
        {/* The bit that slipped away */}
        <circle className={styles.solid} cx="246" cy="5" r="4" />

        {/* The phone, held up: the batch is still adding its rows */}
        <rect className={styles.tint} x="206" y="62" width="80" height="112" rx="16" />
        <rect className={styles.thin} x="216" y="74" width="60" height="78" rx="6" />
        <path className={styles.thin} d="M226 92h30" />
        <rect className={styles.thin} x="226" y="112" width="40" height="8" rx="4" />
        <rect className={styles.solid} x="226" y="112" width="18" height="8" rx="4" />
        <rect className={styles.solid} x="234" y="160" width="24" height="5" rx="2.5" />

        {/* Character, the same round body as the 404 scene */}
        <path
          className={styles.tint}
          d="M27 240C7.5 187.5 21 127.5 75 117c57-10.5 99 22.5 100.5 75c1.5 49.5-16.5 72-61.5 73.5c-49.5 1.5-72-6-87-25.5z"
        />
        <rect className={styles.solid} x="42" y="253.5" width="25.5" height="13.5" rx="6.75" />
        <rect className={styles.solid} x="96" y="253.5" width="25.5" height="13.5" rx="6.75" />

        {/* Face: calm, eyes on the phone */}
        <circle className={styles.solid} cx="102" cy="164" r="7" />
        <circle className={styles.solid} cx="134" cy="161" r="7" />
        <path className={styles.thin} d="M114 192q11 6 22 0" />
        <circle className={styles.tint} cx="84" cy="186" r="4.5" />
        <circle className={styles.tint} cx="150" cy="182" r="4.5" />

        {/* Arm holding the phone up */}
        <path className={styles.arm} d="M158 198q20-14 38-40" />
        <circle className={styles.solid} cx="204" cy="152" r="8.5" />
      </g>
    </svg>
  );
}
