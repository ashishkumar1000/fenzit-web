import styles from "./AttendanceArt.module.css";

/**
 * Decorative hero scene for the attendance page: an office inside a location
 * zone, a phone showing a verified check-in, and an approved leave calendar.
 * It carries no information on its own, so screen readers skip it.
 */
export function AttendanceArt() {
  return (
    <svg
      className={styles.art}
      xmlns="http://www.w3.org/2000/svg"
      width={480}
      height={360}
      viewBox="0 0 480 360"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <circle cx="242" cy="178" r="152" fill="var(--art-tint)" />

      <circle
        cx="124"
        cy="190"
        r="90"
        fill="var(--art-surface)"
        stroke="var(--art-ink)"
        strokeWidth="4"
      />

      <ellipse cx="124" cy="260" rx="58" ry="8" fill="var(--art-tint)" />

      <rect x="92" y="116" width="64" height="118" rx="8" fill="var(--art-surface)" />
      <path
        d="M100 116H148A8 8 0 0 1 156 124V138H92V124A8 8 0 0 1 100 116Z"
        fill="var(--art-ink)"
      />
      <rect x="92" y="116" width="64" height="118" rx="8" stroke="var(--art-ink)" strokeWidth="4" />

      <rect x="106" y="151" width="14" height="13" rx="3" fill="var(--art-tint)" />
      <rect x="128" y="151" width="14" height="13" rx="3" fill="var(--art-tint)" />
      <rect x="106" y="174" width="14" height="13" rx="3" fill="var(--art-tint)" />
      <rect x="128" y="174" width="14" height="13" rx="3" fill="var(--art-tint)" />
      <rect x="106" y="197" width="14" height="13" rx="3" fill="var(--art-tint)" />
      <rect x="128" y="197" width="14" height="13" rx="3" fill="var(--art-tint)" />

      <rect
        x="72"
        y="230"
        width="104"
        height="28"
        rx="7"
        fill="var(--art-surface)"
        stroke="var(--art-ink)"
        strokeWidth="4"
      />
      <rect x="82" y="241" width="18" height="8" rx="4" fill="var(--art-tint)" />
      <rect x="148" y="241" width="18" height="8" rx="4" fill="var(--art-tint)" />
      <path d="M112 258V246A12 12 0 0 1 136 246V258Z" fill="var(--art-ink)" />

      <path
        d="M183 68C199.02 68 212 80.98 212 97C212 119 195.5 139 183 161C170.5 139 154 119 154 97C154 80.98 166.98 68 183 68Z"
        fill="var(--art-ink)"
      />
      <circle cx="183" cy="97" r="10.5" fill="var(--art-paper)" />

      <rect x="226" y="76" width="106" height="212" rx="26" fill="var(--art-ink)" />
      <rect x="331" y="119" width="5" height="28" rx="2.5" fill="var(--art-ink)" />
      <rect x="233" y="83" width="92" height="198" rx="19" fill="var(--art-surface)" />
      <rect x="262" y="91" width="34" height="8" rx="4" fill="var(--art-ink)" />

      <rect x="245" y="110" width="68" height="72" rx="14" fill="var(--art-tint)" />
      <circle
        cx="279"
        cy="145"
        r="22.5"
        fill="var(--art-paper)"
        stroke="var(--art-ink)"
        strokeWidth="3.5"
      />
      <path
        d="M279 132.5C283.97 132.5 288 136.53 288 141.5C288 148.5 282.5 154 279 160C275.5 154 270 148.5 270 141.5C270 136.53 274.03 132.5 279 132.5Z"
        fill="var(--art-ink)"
      />
      <circle cx="279" cy="141.5" r="3.3" fill="var(--art-paper)" />

      <rect x="245" y="192" width="68" height="46" rx="14" fill="var(--art-tint)" />
      <circle cx="263" cy="215" r="11.5" fill="var(--art-accent)" />
      <path
        d="M257.5 215.2L261.3 219L268.5 211.4"
        stroke="var(--art-surface)"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect x="281" y="208.5" width="23" height="6" rx="3" fill="var(--art-ink)" />
      <rect x="281" y="218.5" width="15" height="5" rx="2.5" fill="var(--art-ink)" />

      <rect x="245" y="250" width="68" height="18" rx="9" fill="var(--art-ink)" />
      <rect x="267" y="257" width="24" height="4" rx="2" fill="var(--art-paper)" />

      <g transform="rotate(4 400 112)">
        <rect x="351" y="56" width="98" height="112" rx="16" fill="var(--art-surface)" />
        <path
          d="M367 56H433A16 16 0 0 1 449 72V88H351V72A16 16 0 0 1 367 56Z"
          fill="var(--art-tint)"
        />
        <line x1="351" y1="88" x2="449" y2="88" stroke="var(--art-ink)" strokeWidth="4" />
        <rect
          x="351"
          y="56"
          width="98"
          height="112"
          rx="16"
          stroke="var(--art-ink)"
          strokeWidth="4"
        />
        <rect x="372" y="45" width="7" height="24" rx="3.5" fill="var(--art-ink)" />
        <rect x="421" y="45" width="7" height="24" rx="3.5" fill="var(--art-ink)" />
        <rect x="368" y="101" width="10" height="12" rx="3" fill="var(--art-tint)" />
        <rect x="386" y="101" width="10" height="12" rx="3" fill="var(--art-tint)" />
        <rect x="404" y="101" width="10" height="12" rx="3" fill="var(--art-tint)" />
        <rect x="422" y="101" width="10" height="12" rx="3" fill="var(--art-tint)" />
        <rect x="368" y="122" width="46" height="12" rx="6" fill="var(--art-ink)" />
        <rect x="422" y="122" width="10" height="12" rx="3" fill="var(--art-tint)" />
        <rect x="368" y="143" width="10" height="12" rx="3" fill="var(--art-tint)" />
        <rect x="386" y="143" width="10" height="12" rx="3" fill="var(--art-tint)" />
        <rect x="404" y="143" width="10" height="12" rx="3" fill="var(--art-tint)" />
        <rect x="422" y="143" width="10" height="12" rx="3" fill="var(--art-tint)" />
      </g>
    </svg>
  );
}
