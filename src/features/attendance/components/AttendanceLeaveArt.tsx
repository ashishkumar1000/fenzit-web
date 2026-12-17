import styles from "./AttendanceLeaveArt.module.css";

/**
 * Decorative scene for the leave section: a phone leave request flowing to a
 * manager's one-tap approval. It carries no information, so screen readers skip it.
 */
export function AttendanceLeaveArt() {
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
      <g strokeLinecap="round" strokeLinejoin="round">
        <circle cx="240" cy="184" r="140" fill="var(--art-tint)" />
        <circle cx="408" cy="92" r="50" fill="var(--art-tint)" />

        <path d="M 176 132 C 206 132 204 80 243 80" stroke="var(--art-ink)" strokeWidth="4.5" />
        <path d="M 243 69 L 254 80 L 243 91" stroke="var(--art-ink)" strokeWidth="4.5" />

        <g transform="rotate(-8 130 180)">
          <rect x="181" y="126" width="5" height="30" rx="2.5" fill="var(--art-ink)" />
          <rect x="78" y="58" width="104" height="244" rx="26" fill="var(--art-ink)" />
          <rect x="90" y="70" width="80" height="220" rx="18" fill="var(--art-surface)" />
          <rect x="117" y="77" width="26" height="6" rx="3" fill="var(--art-ink)" />

          <rect x="101" y="95" width="28" height="8" rx="4" fill="var(--art-ink)" />
          <circle cx="152" cy="99" r="5" fill="var(--art-tint)" />

          <rect x="98" y="116" width="13" height="13" rx="4.5" fill="var(--art-tint)" />
          <rect x="115" y="116" width="13" height="13" rx="4.5" fill="var(--art-tint)" />
          <rect x="132" y="116" width="13" height="13" rx="4.5" fill="var(--art-tint)" />
          <rect x="149" y="116" width="13" height="13" rx="4.5" fill="var(--art-tint)" />

          <rect x="98" y="134" width="47" height="16" rx="8" fill="var(--art-ink)" />
          <rect x="149" y="135" width="13" height="13" rx="4.5" fill="var(--art-tint)" />

          <rect x="98" y="154" width="13" height="13" rx="4.5" fill="var(--art-tint)" />
          <rect x="115" y="154" width="13" height="13" rx="4.5" fill="var(--art-tint)" />
          <rect x="132" y="154" width="13" height="13" rx="4.5" fill="var(--art-tint)" />
          <rect x="149" y="154" width="13" height="13" rx="4.5" fill="var(--art-tint)" />

          <rect x="98" y="188" width="54" height="8" rx="4" fill="var(--art-tint)" />
          <rect x="98" y="203" width="34" height="8" rx="4" fill="var(--art-tint)" />

          <rect x="101" y="234" width="58" height="30" rx="15" fill="var(--art-ink)" />
          <path
            d="M 130 255 L 130 243 M 123 250 L 130 243 L 137 250"
            stroke="var(--art-surface)"
            strokeWidth="3.5"
          />
        </g>

        <rect
          x="244"
          y="100"
          width="192"
          height="198"
          rx="24"
          fill="var(--art-surface)"
          stroke="var(--art-ink)"
          strokeWidth="4.5"
        />

        <rect x="266" y="124" width="44" height="12" rx="6" fill="var(--art-ink)" />
        <rect x="318" y="124" width="28" height="12" rx="6" fill="var(--art-tint)" />
        <circle cx="407" cy="130" r="6" fill="var(--art-tint)" />

        <rect x="268" y="146" width="20" height="7" rx="3.5" fill="var(--art-tint)" />
        <rect x="299" y="146" width="20" height="7" rx="3.5" fill="var(--art-tint)" />
        <rect x="330" y="146" width="20" height="7" rx="3.5" fill="var(--art-tint)" />
        <rect x="361" y="146" width="20" height="7" rx="3.5" fill="var(--art-tint)" />
        <rect x="392" y="146" width="20" height="7" rx="3.5" fill="var(--art-tint)" />

        <rect x="266" y="166" width="24" height="28" rx="8" fill="var(--art-ink)" />
        <rect x="297" y="166" width="24" height="28" rx="8" fill="var(--art-ink)" />
        <rect x="328" y="166" width="24" height="28" rx="8" fill="var(--art-ink)" />
        <rect x="359" y="166" width="24" height="28" rx="8" fill="var(--art-tint)" />
        <rect x="390" y="166" width="24" height="28" rx="8" fill="var(--art-tint)" />

        <rect x="266" y="204" width="24" height="28" rx="8" fill="var(--art-ink)" />
        <rect
          x="297"
          y="200"
          width="86"
          height="36"
          rx="10"
          fill="var(--art-tint)"
          stroke="var(--art-ink)"
          strokeWidth="4"
        />
        <rect x="390" y="204" width="24" height="28" rx="8" fill="var(--art-tint)" />

        <rect x="266" y="242" width="24" height="28" rx="8" fill="var(--art-tint)" />
        <rect x="297" y="242" width="24" height="28" rx="8" fill="var(--art-tint)" />
        <rect x="328" y="242" width="24" height="28" rx="8" fill="var(--art-ink)" />
        <rect x="359" y="242" width="24" height="28" rx="8" fill="var(--art-ink)" />
        <rect x="390" y="242" width="24" height="28" rx="8" fill="var(--art-tint)" />

        <rect
          x="262"
          y="54"
          width="140"
          height="52"
          rx="26"
          stroke="var(--art-surface)"
          strokeWidth="10"
        />
        <rect
          x="262"
          y="54"
          width="140"
          height="52"
          rx="26"
          fill="var(--art-surface)"
          stroke="var(--art-ink)"
          strokeWidth="4.5"
        />
        <circle cx="290" cy="80" r="15" fill="var(--art-accent)" />
        <path d="M 283 80.5 L 288 85.5 L 298 75.5" stroke="var(--art-surface)" strokeWidth="3.5" />
        <rect x="314" y="73" width="46" height="10" rx="5" fill="var(--art-ink)" />
        <rect x="314" y="88" width="28" height="8" rx="4" fill="var(--art-tint)" />
      </g>
    </svg>
  );
}
