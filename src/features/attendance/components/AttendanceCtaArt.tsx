import styles from "./AttendanceCtaArt.module.css";

function LeftMotif() {
  return (
    <>
      <g opacity="0.92">
        <path d="M 253.97 193.33 A 104 104 0 1 1 196.3 126.99" />
        <path d="M 181.44 66.4 A 158 158 0 0 1 244.63 92.57" />
        <path d="M 289.43 140.62 A 158 158 0 0 1 309.6 194.56" />
        <circle cx="269.55" cy="114.24" r="22" />
        <circle cx="269.55" cy="114.24" r="4.5" fill="currentColor" stroke="none" />
        <rect x="96.5" y="206" width="13" height="32" rx="6.5" />
        <rect x="122" y="196" width="13" height="52" rx="6.5" />
        <rect x="147.5" y="184" width="13" height="76" rx="6.5" />
        <rect x="173" y="198" width="13" height="48" rx="6.5" />
        <rect x="198.5" y="208" width="13" height="28" rx="6.5" />
      </g>
      <g opacity="0.62">
        <circle cx="104.93" cy="343.46" r="2.2" fill="currentColor" stroke="none" />
        <circle cx="83.72" cy="332.55" r="2.2" fill="currentColor" stroke="none" />
        <circle cx="64.84" cy="317.98" r="2.2" fill="currentColor" stroke="none" />
        <circle cx="48.92" cy="300.23" r="2.2" fill="currentColor" stroke="none" />
        <circle cx="36.48" cy="279.88" r="2.2" fill="currentColor" stroke="none" />
        <circle cx="27.94" cy="257.62" r="2.2" fill="currentColor" stroke="none" />
        <circle cx="23.57" cy="234.18" r="2.2" fill="currentColor" stroke="none" />
        <circle cx="23.52" cy="210.33" r="2.2" fill="currentColor" stroke="none" />
        <circle cx="27.8" cy="186.87" r="2.2" fill="currentColor" stroke="none" />
        <circle cx="36.26" cy="164.57" r="2.2" fill="currentColor" stroke="none" />
      </g>
    </>
  );
}

function RightMotif() {
  return (
    <>
      <g opacity="0.92">
        <path d="M 991.89 185.22 A 76 76 0 0 1 1048.91 276.5 A 68 68 0 0 1 966.89 327.03 A 60 60 0 0 1 922.85 254.28 A 52 52 0 0 1 986.34 216.73 A 44 44 0 0 1 1017.39 270.95 A 36 36 0 0 1 972.44 295.51" />
        <path d="M 1016 192 C 1060 178 1100 132 1158 80" />
        <path d="M 1035.5 208.4 C 1080 194 1120 148 1164 108" />
        <path d="M 1052.2 234 C 1094 218 1134 168 1170 138" />
        <circle cx="1158" cy="80" r="4.5" fill="currentColor" stroke="none" />
        <circle cx="1164" cy="108" r="4.5" fill="currentColor" stroke="none" />
        <circle cx="1170" cy="138" r="4.5" fill="currentColor" stroke="none" />
      </g>
      <g opacity="0.55">
        <circle cx="937.33" cy="355.35" r="2.2" fill="currentColor" stroke="none" />
        <circle cx="919.22" cy="344.9" r="2.2" fill="currentColor" stroke="none" />
        <circle cx="903.69" cy="330.91" r="2.2" fill="currentColor" stroke="none" />
        <circle cx="891.4" cy="314" r="2.2" fill="currentColor" stroke="none" />
        <circle cx="882.89" cy="294.9" r="2.2" fill="currentColor" stroke="none" />
        <circle cx="878.55" cy="274.45" r="2.2" fill="currentColor" stroke="none" />
      </g>
    </>
  );
}

function CompactMotif() {
  return (
    <>
      <g opacity="0.92">
        <path d="M 12 30 A 26 26 0 0 1 38 4" />
        <path d="M 22 30 A 16 16 0 0 1 38 14" />
        <circle cx="56" cy="23" r="2.4" fill="currentColor" stroke="none" />
        <rect x="72" y="12" width="6" height="16" rx="3" />
        <rect x="84" y="5" width="6" height="23" rx="3" />
        <rect x="96" y="15" width="6" height="13" rx="3" />
      </g>
      <g opacity="0.55">
        <circle cx="126" cy="18" r="1.8" fill="currentColor" stroke="none" />
        <circle cx="140" cy="18" r="1.8" fill="currentColor" stroke="none" />
        <circle cx="154" cy="18" r="1.8" fill="currentColor" stroke="none" />
        <circle cx="206" cy="18" r="1.8" fill="currentColor" stroke="none" />
        <circle cx="220" cy="18" r="1.8" fill="currentColor" stroke="none" />
        <circle cx="234" cy="18" r="1.8" fill="currentColor" stroke="none" />
      </g>
      <g opacity="0.42">
        <rect x="176" y="12" width="8" height="8" rx="1.5" transform="rotate(45 180 16)" />
      </g>
      <g opacity="0.92" transform="translate(360 0) scale(-1 1)">
        <path d="M 12 30 A 26 26 0 0 1 38 4" />
        <path d="M 22 30 A 16 16 0 0 1 38 14" />
        <circle cx="56" cy="23" r="2.4" fill="currentColor" stroke="none" />
        <rect x="72" y="12" width="6" height="16" rx="3" />
        <rect x="84" y="5" width="6" height="23" rx="3" />
        <rect x="96" y="15" width="6" height="13" rx="3" />
      </g>
    </>
  );
}

/**
 * Decorative geometric line illustration behind the CTA panel: a calm workday
 * rhythm around the edges, with the centre left clear for the copy. Phones get
 * compact top and bottom edge strips inside the panel padding, clear of the copy.
 */
export function AttendanceCtaArt() {
  return (
    <>
      <svg
        className={`${styles.art} ${styles.desktop}`}
        xmlns="http://www.w3.org/2000/svg"
        width={1200}
        height={420}
        viewBox="0 0 1200 420"
        fill="none"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
        focusable="false"
      >
        <LeftMotif />
        <RightMotif />
        <g opacity="0.42">
          <rect x="595.5" y="23.5" width="9" height="9" rx="1.5" transform="rotate(45 600 28)" />
          <circle cx="540" cy="31" r="2.2" fill="currentColor" stroke="none" />
          <circle cx="660" cy="31" r="2.2" fill="currentColor" stroke="none" />
          <circle cx="600" cy="392" r="4.5" />
          <circle cx="540" cy="389" r="2.2" fill="currentColor" stroke="none" />
          <circle cx="660" cy="389" r="2.2" fill="currentColor" stroke="none" />
        </g>
      </svg>
      <svg
        className={`${styles.art} ${styles.mobile} ${styles.mobileTop}`}
        xmlns="http://www.w3.org/2000/svg"
        width={360}
        height={32}
        viewBox="0 0 360 32"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
        preserveAspectRatio="xMidYMid meet"
        aria-hidden="true"
        focusable="false"
      >
        <CompactMotif />
      </svg>
      <svg
        className={`${styles.art} ${styles.mobile} ${styles.mobileBottom}`}
        xmlns="http://www.w3.org/2000/svg"
        width={360}
        height={32}
        viewBox="0 0 360 32"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
        preserveAspectRatio="xMidYMid meet"
        aria-hidden="true"
        focusable="false"
      >
        <CompactMotif />
      </svg>
    </>
  );
}
