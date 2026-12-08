import { useId } from "react";
import styles from "./PayrollUnavailableArt.module.css";

/**
 * Decorative scene for the payroll page's failed load, in the console's
 * one-colour sketch style: the round character sits with a calculator whose
 * screen is blank, its battery slipped out and resting on the floor. Nothing
 * says the money is gone — the tool that adds it up is out of power — so the
 * picture reads as "ask again", not "this month is lost". It carries no
 * information, so screen readers skip it.
 */
export function PayrollUnavailableArt() {
  const uid = useId();
  const filterId = `${uid}-sketch`;
  return (
    <svg className={styles.art} viewBox="0 0 340 300" aria-hidden="true" focusable="false">
      <defs>
        <filter id={filterId} x="-5%" y="-5%" width="110%" height="110%">
          <feTurbulence type="fractalNoise" baseFrequency="0.04" numOctaves="2" seed="3" />
          <feDisplacementMap in="SourceGraphic" scale="4" />
        </filter>
      </defs>

      <g filter={`url(#${filterId})`}>
        {/* Ground shadow */}
        <path className={styles.tint} d="M12 278q64-12 146 0t138 0q-64 14-138 12t-146-12z" />

        {/* Character, seated and waiting */}
        <path
          className={styles.tint}
          d="M36 246C16 194 28 138 86 126c60-12 106 22 108 78 2 46-18 64-68 66-48 2-72-4-90-24z"
        />
        <rect className={styles.solid} x="42" y="256" width="32" height="16" rx="8" />
        <rect className={styles.solid} x="114" y="256" width="32" height="16" rx="8" />
        <circle className={styles.solid} cx="80" cy="176" r="8" />
        <circle className={styles.solid} cx="128" cy="176" r="8" />
        <path className={styles.thin} d="M98 206h16" />
        <circle className={styles.tint} cx="58" cy="196" r="5" />
        <circle className={styles.tint} cx="150" cy="196" r="5" />

        {/* Calculator, its screen blank */}
        <g transform="rotate(-5 264 223)">
          <rect className={styles.tint} x="216" y="178" width="92" height="90" rx="9" />
          <rect className={styles.thin} x="229" y="189" width="66" height="24" rx="4" />
          <circle className={styles.solid} cx="236" cy="232" r="4" />
          <circle className={styles.solid} cx="262" cy="232" r="4" />
          <circle className={styles.solid} cx="288" cy="232" r="4" />
          <circle className={styles.solid} cx="236" cy="252" r="4" />
          <circle className={styles.solid} cx="262" cy="252" r="4" />
          <circle className={styles.solid} cx="288" cy="252" r="4" />
        </g>

        {/* The battery that slipped out */}
        <g transform="rotate(8 177 283)">
          <rect className={styles.tint} x="156" y="274" width="36" height="16" rx="4" />
          <rect className={styles.solid} x="192" y="278" width="6" height="8" rx="2" />
          <path className={styles.thin} d="M184 276v12" />
        </g>

        {/* Arm resting against the dead calculator */}
        <path className={styles.arm} d="M180 204q22 4 30 24" />
        <circle className={styles.solid} cx="214" cy="236" r="9" />
      </g>
    </svg>
  );
}
