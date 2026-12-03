import styles from "./DemoRouteIllustration.module.css";

/**
 * The small route picture on the demo page: a pin, a dashed path and two job cards.
 * Decoration only — it repeats the agenda, so a screen reader skips it.
 */
export function DemoRouteIllustration() {
  return (
    <svg
      className={styles.frame}
      viewBox="0 0 520 250"
      role="presentation"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <pattern id="demo-route-dots" width="18" height="18" patternUnits="userSpaceOnUse">
          <circle cx="2" cy="2" r="1.4" fill="var(--color-status-progress-border)" />
        </pattern>
      </defs>

      <rect width="520" height="250" rx="16" fill="var(--color-primary-soft)" />
      <rect width="520" height="250" rx="16" fill="url(#demo-route-dots)" opacity="0.55" />

      {/* The dashed route from the pin to the first card, then on to the second. */}
      <path
        d="M96 158c24-4 44-22 66-34s44-20 68-18"
        fill="none"
        stroke="var(--color-primary)"
        strokeWidth="2"
        strokeDasharray="5 6"
        strokeLinecap="round"
      />
      <path
        d="M352 118c22 2 38 10 50 24"
        fill="none"
        stroke="var(--color-primary)"
        strokeWidth="2"
        strokeDasharray="5 6"
        strokeLinecap="round"
      />

      {/* The pin. */}
      <path
        d="M64 128c0-13 10.7-24 24-24s24 11 24 24c0 17-24 38-24 38s-24-21-24-38Z"
        fill="var(--color-primary)"
      />
      <circle cx="88" cy="128" r="8" fill="var(--color-on-primary)" />

      {/* First job card: a check, a title bar and a progress bar. */}
      <g>
        <rect
          x="196"
          y="52"
          width="170"
          height="86"
          rx="10"
          fill="var(--color-surface-card)"
          stroke="var(--color-border-subtle)"
        />
        <circle cx="216" cy="72" r="9" fill="var(--color-status-done-bg)" />
        <path
          d="m211.5 72 3 3 6-6"
          fill="none"
          stroke="var(--color-status-done-solid)"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <rect x="234" y="66" width="112" height="8" rx="4" fill="var(--color-text-strong)" />
        <rect x="234" y="84" width="92" height="6" rx="3" fill="var(--color-border-default)" />
        <rect x="208" y="108" width="146" height="8" rx="4" fill="var(--color-surface-sunken)" />
        <rect x="208" y="108" width="96" height="8" rx="4" fill="var(--color-status-done-solid)" />
      </g>

      {/* Second job card. */}
      <g>
        <rect
          x="352"
          y="132"
          width="132"
          height="72"
          rx="10"
          fill="var(--color-surface-card)"
          stroke="var(--color-border-subtle)"
        />
        <circle cx="370" cy="150" r="8" fill="var(--color-status-done-bg)" />
        <path
          d="m366 150 2.6 2.6 5.4-5.2"
          fill="none"
          stroke="var(--color-status-done-solid)"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <rect x="386" y="145" width="78" height="7" rx="3.5" fill="var(--color-text-strong)" />
        <rect x="362" y="172" width="92" height="6" rx="3" fill="var(--color-border-default)" />
      </g>
    </svg>
  );
}
