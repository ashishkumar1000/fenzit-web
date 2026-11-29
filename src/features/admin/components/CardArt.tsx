// Hand-drawn card art (empty state, dossier header, help card). Each was made
// by its own research agent from a "soul" brief; stroke line art, currentColor
// with one blue accent. Decorative, so aria-hidden.
import styles from "./CardArt.module.css";

const LINE = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  focusable: "false",
  "aria-hidden": true,
} as const;

export function EmptyArt({ className }: { className?: string }) {
  return (
    <svg className={className ?? styles.art} viewBox="0 0 240 140" {...LINE}>
      <path
        d="M46 18C78 16.5 118 19.5 152 17L172 36C171 62 173.5 91 171 119C138 121 90 118.5 45 121C46.5 90 44.5 50 46 18Z"
        fill="currentColor"
        fillOpacity="0.12"
      />
      <path d="M152 17C151 25 154.5 33.5 172 36" />
      <path d="M64 28C63 55 65 86 64 112" />
      <path d="M78 62C108 61 140 63.5 160 62" strokeWidth="1.6" />
      <path d="M78 80C110 81 138 79 160 80.5" strokeWidth="1.6" />
      <path d="M78 98C100 97 122 99 142 98" strokeWidth="1.6" />
      <path d="M92 44C106 43 120 45 134 43.5" stroke="#0c66e4" strokeDasharray="2 7" />
      <path d="M79 36L79.5 51" stroke="#0c66e4" />
      <path d="M190 112L207 76L214.5 79.5L197.5 115.5Z" fill="currentColor" fillOpacity="0.12" />
      <path d="M190 112L192.5 124L197.5 115.5" />
      <path d="M190.8 115.5L192.2 121" stroke="#0c66e4" />
      <path d="M208.5 83L213 86" />
    </svg>
  );
}

export function DossierArt({ className }: { className?: string }) {
  return (
    <svg className={className ?? styles.art} viewBox="0 0 200 100" {...LINE}>
      <path
        d="M12 11q0-3 3-3h9q3 0 3 3v18q0 3-3 3h-9q-3 0-3-3z"
        fill="currentColor"
        fillOpacity="0.12"
      />
      <path d="M16 28.5h7" />
      <path d="M42 9l19-2 1 17-20 1z" fill="currentColor" fillOpacity="0.12" />
      <path d="M47 5v6M56 4v6M43 15l18-1" />
      <path d="M15 64l17 1 8 10-8 11-16-2z" fill="currentColor" fillOpacity="0.12" />
      <path d="M21 72a1.6 1.6 0 1 0 .2 0" />
      <path d="M53 85q3-4 3-12 1-8 8-8 7 0 8 8 0 8 3 12z" fill="currentColor" fillOpacity="0.12" />
      <path d="M61 89q3 2 6 0" />
      <path d="M26 21C60 25 92 41 148 47" />
      <path d="M63 16C96 9 122 33 149 45" stroke="#0c66e4" />
      <path d="M41 76C80 82 112 63 149 54" />
      <path d="M76 77C101 75 126 63 150 53" />
      <path
        d="M150 46C158 37 173 43 167 52 161 61 150 53 158 48 166 44 177 52 169 59"
        stroke="#0c66e4"
      />
      <path d="M169 59C177 64 185 61 193 51" stroke="#0c66e4" />
    </svg>
  );
}

export function HelpCardArt({ className }: { className?: string }) {
  return (
    <svg className={className ?? styles.art} viewBox="0 0 200 120" {...LINE}>
      <path d="M8 96 C50 94 90 97 130 95 C158 94 178 96 192 95" />
      <path d="M30 103 C60 102 84 104 112 103" strokeOpacity="0.5" />
      <path
        d="M58 89 L74 69 C88 70 100 71 113 72 L97 91 C85 90 70 90 58 89 Z"
        fill="currentColor"
        fillOpacity="0.12"
      />
      <path d="M104 73 C105 78 108 80 112 80" strokeWidth="1.5" />
      <path d="M72 80 C78 78 84 79 92 77" stroke="#0c66e4" />
      <path d="M69 85 C75 83 80 84 86 83" stroke="#0c66e4" />
      <path d="M14 78 C20 77 26 78 33 77" stroke="#0c66e4" />
      <path
        d="M139 70 C138 82 142 93 152 92 C162 92 166 81 165 70 C158 72 146 71 139 70 Z"
        fill="currentColor"
        fillOpacity="0.12"
      />
      <path d="M165 74 C177 72 177 87 163 85" />
      <path d="M134 96 C148 99 166 98 172 95" strokeOpacity="0.6" />
      <path d="M148 62 C144 57 152 54 148 48" />
      <path d="M158 63 C154 58 162 55 158 50" />
    </svg>
  );
}
