import { useId } from "react";
import styles from "./SettingsUnavailableArt.module.css";

/**
 * Decorative scene for the Settings page's failure card, in the console's
 * one-colour sketch style: primary blue lines on a pale blue tint. A settings
 * panel stands with its dial and sliders still in place; its cord lies
 * unplugged on the floor beside a gear that has come off. Nothing is broken,
 * only not connected yet, which is the calm reading the card's copy needs.
 * It carries no information, so screen readers skip it.
 */
export function SettingsUnavailableArt() {
  const uid = useId();
  const filterId = `${uid}-sketch`;
  return (
    <svg className={styles.art} viewBox="0 0 340 300" aria-hidden="true" focusable="false">
      <defs>
        <filter id={filterId} x="-5%" y="-5%" width="110%" height="110%">
          <feTurbulence type="fractalNoise" baseFrequency="0.04" numOctaves="2" seed="19" />
          <feDisplacementMap in="SourceGraphic" scale="4" />
        </filter>
      </defs>

      <g
        transform="translate(162 160) scale(0.92) translate(-162 -160)"
        filter={`url(#${filterId})`}
      >
        {/* The floor everything rests on */}
        <path className={styles.thin} d="M12 266q78-8 152 0t152 0" />

        {/* Settings panel: a dial and two sliders */}
        <rect className={styles.tint} x="92" y="52" width="178" height="200" rx="18" />
        <circle className={styles.thin} cx="181" cy="118" r="32" />
        <circle className={styles.solid} cx="181" cy="118" r="7" />
        <path className={styles.thin} d="M181 118l20-24" />
        <path className={styles.thin} d="M122 184h118" />
        <circle className={styles.solid} cx="170" cy="184" r="12" />
        <path className={styles.thin} d="M122 222h118" />
        <circle className={styles.solid} cx="218" cy="222" r="12" />

        {/* Feet, so the panel stands rather than floats */}
        <rect className={styles.solid} x="112" y="252" width="34" height="14" rx="7" />
        <rect className={styles.solid} x="216" y="252" width="34" height="14" rx="7" />

        {/* The socket it belongs in, and the cord that came out of it */}
        <rect className={styles.tint} x="264" y="174" width="14" height="28" rx="5" />
        <path className={styles.thin} d="M278 188q36 26 32 54t8 11" />

        {/* The plug, set down on the floor, prongs still showing */}
        <g transform="rotate(-16 299 259)">
          <rect className={styles.tint} x="282" y="250" width="34" height="18" rx="6" />
          <path className={styles.arm} d="M322 259h-9" />
          <path className={styles.thin} d="M282 254h-12" />
          <path className={styles.thin} d="M282 264h-12" />
        </g>

        {/* The gear that came off, waiting beside the panel */}
        <g transform="translate(-6 0)">
          <rect className={styles.solid} x="41.5" y="186" width="13" height="18" rx="2.5" />
          <rect
            className={styles.solid}
            x="41.5"
            y="186"
            width="13"
            height="18"
            rx="2.5"
            transform="rotate(60 48 226)"
          />
          <rect
            className={styles.solid}
            x="41.5"
            y="186"
            width="13"
            height="18"
            rx="2.5"
            transform="rotate(120 48 226)"
          />
          <rect
            className={styles.solid}
            x="41.5"
            y="186"
            width="13"
            height="18"
            rx="2.5"
            transform="rotate(180 48 226)"
          />
          <rect
            className={styles.solid}
            x="41.5"
            y="186"
            width="13"
            height="18"
            rx="2.5"
            transform="rotate(240 48 226)"
          />
          <rect
            className={styles.solid}
            x="41.5"
            y="186"
            width="13"
            height="18"
            rx="2.5"
            transform="rotate(300 48 226)"
          />
          <circle className={styles.tint} cx="48" cy="226" r="24" />
          <circle className={styles.thin} cx="48" cy="226" r="10" />
        </g>
      </g>
    </svg>
  );
}
