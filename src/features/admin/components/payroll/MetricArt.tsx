/**
 * The faint scenes behind the month card's five headline numbers — one
 * illustration per tile, drawn as single-weight outline in `currentColor`
 * and set to watermark strength by the tile. They are pure decoration: no
 * figures, no text, nothing a reader should try to interpret as data. The
 * shapes keep to the tile's right side so the label and the number stay on
 * clean ground.
 */
import type { ReactNode } from "react";
import styles from "./MetricArt.module.css";

export type MetricArtKind = "employees" | "slips" | "recovery" | "raised" | "extras";

export function MetricArt({ kind }: { kind: MetricArtKind }) {
  return (
    <span className={styles.art} aria-hidden="true">
      <svg viewBox="0 0 100 100" fill="none" focusable="false">
        {SCENES[kind]}
      </svg>
    </span>
  );
}

const SCENES: Record<MetricArtKind, ReactNode> = {
  // A small crew, shoulders up: headcount as presence.
  employees: (
    <g stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <circle cx="74" cy="40" r="9" />
      <path d="M58 82c0-16 7-24 16-24s16 8 16 24" />
      <circle cx="44" cy="52" r="7" />
      <path d="M32 86c0-13 5-20 12-20s12 7 12 20" />
      <circle cx="93" cy="56" r="6" />
      <path d="M84 88c0-10 4-17 9-17s9 7 9 17" />
    </g>
  ),
  // Two payslips, the front one ruled: repetition says "count", no digit.
  slips: (
    <g
      transform="rotate(-8 66 66)"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect x="54" y="28" width="40" height="56" rx="4" />
      <rect x="38" y="38" width="40" height="56" rx="4" />
      <path d="M46 52h24M46 62h24M46 72h14" />
    </g>
  ),
  // A coin inside a returning arrow: money still owed comes back.
  recovery: (
    <g stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <circle cx="56" cy="52" r="15" />
      <circle cx="56" cy="52" r="6" />
      <path d="M80 38a26 26 0 1 1-6 30" />
      <path d="M81 34l-10 3 5 9" />
    </g>
  ),
  // A calendar with one new amount marked: what this month raised.
  raised: (
    <g
      transform="rotate(-6 66 62)"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect x="40" y="28" width="52" height="56" rx="6" />
      <path d="M40 44h52" />
      <path d="M54 20v14M78 20v14" />
      <path d="M60 62v18M51 71h18" />
    </g>
  ),
  // Two slips, the front one peeling up, with the only solid mark: a plus.
  extras: (
    <g stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <g transform="rotate(8 62 62)">
        <rect x="56" y="32" width="38" height="52" rx="4" />
        <rect x="44" y="44" width="38" height="52" rx="4" />
        <path d="M52 58h22M52 68h22" />
      </g>
      <circle cx="84" cy="28" r="9" fill="currentColor" fillOpacity={0.2} />
      <path d="M84 23v10M79 28h10" />
    </g>
  ),
};
