import { useId } from "react";
import styles from "./FeaturesHeroArt.module.css";

const CELL_FILL = {
  ink: "var(--feat-ink)",
  mid: "var(--feat-mid)",
  tint: "var(--feat-tint)",
  green: "var(--feat-green)",
} as const;

type CellTone = keyof typeof CELL_FILL;

const HERO_GRID: CellTone[] = [
  "ink",
  "ink",
  "ink",
  "mid",
  "ink",
  "tint",
  "tint",
  "ink",
  "green",
  "ink",
  "ink",
  "mid",
  "tint",
  "tint",
  "ink",
  "ink",
  "mid",
  "ink",
  "ink",
  "tint",
  "tint",
  "ink",
  "ink",
  "ink",
  "tint",
  "tint",
  "tint",
  "tint",
];

/**
 * Hero section background: a faint dot grid and three concentric-ish arcs.
 * Decorative only, so screen readers skip it.
 */
export function FeaturesHeroBackdrop() {
  const dotId = `feat-hero-dots-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;

  return (
    <svg
      className={styles.backdrop}
      xmlns="http://www.w3.org/2000/svg"
      width={1440}
      height={720}
      viewBox="0 0 1440 720"
      fill="none"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <pattern id={dotId} width={28} height={28} patternUnits="userSpaceOnUse">
          <circle cx={2} cy={2} r={1.2} fill="var(--feat-line)" fillOpacity={0.35} />
        </pattern>
      </defs>
      <rect width={1440} height={720} fill={`url(#${dotId})`} />
      <circle
        cx={1180}
        cy={140}
        r={320}
        stroke="var(--feat-line)"
        strokeOpacity={0.35}
        strokeWidth={1.5}
      />
      <circle
        cx={1180}
        cy={140}
        r={220}
        stroke="var(--feat-line)"
        strokeOpacity={0.28}
        strokeWidth={1.5}
      />
      <circle
        cx={180}
        cy={600}
        r={260}
        stroke="var(--feat-line)"
        strokeOpacity={0.25}
        strokeWidth={1.5}
      />
    </svg>
  );
}

/**
 * Hero scene: a job steps card, a route card, a photo and signature proof
 * card, and a monthly attendance grid floating over a pale-blue well.
 */
export function FeaturesHeroArt() {
  const dotId = `feat-hero-well-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;

  return (
    <svg
      className={styles.art}
      xmlns="http://www.w3.org/2000/svg"
      width={800}
      height={640}
      viewBox="0 0 800 640"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <pattern id={dotId} width={24} height={24} patternUnits="userSpaceOnUse">
          <circle cx={3} cy={3} r={1.5} fill="var(--feat-line)" fillOpacity={0.55} />
        </pattern>
      </defs>
      <rect width={800} height={640} fill="var(--feat-tint)" />
      <rect width={800} height={640} fill={`url(#${dotId})`} />
      <circle
        cx={400}
        cy={320}
        r={270}
        stroke="var(--feat-mid)"
        strokeOpacity={0.25}
        strokeWidth={2}
      />
      <circle
        cx={400}
        cy={320}
        r={190}
        stroke="var(--feat-ink)"
        strokeDasharray="8 8"
        strokeOpacity={0.15}
        strokeWidth={2}
      />
      <path
        d="M 400 180 C 490 120, 560 140, 610 175"
        stroke="var(--feat-ink)"
        strokeDasharray="6 6"
        strokeWidth={2}
      />
      <path d="M 240 420 C 190 450, 175 490, 195 520" stroke="var(--feat-mid)" strokeWidth={2} />
      <path
        d="M 520 420 C 575 445, 600 475, 610 500"
        stroke="var(--feat-ink)"
        strokeDasharray="5 5"
        strokeWidth={2}
      />

      <rect
        x={200}
        y={130}
        width={380}
        height={360}
        rx={20}
        fill="var(--feat-surface)"
        stroke="var(--feat-line)"
        strokeWidth={2}
      />
      <rect x={228} y={160} width={140} height={14} rx={7} fill="var(--feat-ink)" />
      <rect x={228} y={186} width={90} height={10} rx={5} fill="var(--feat-line)" />
      <rect
        x={492}
        y={160}
        width={60}
        height={24}
        rx={12}
        fill="var(--feat-tint)"
        stroke="var(--feat-mid)"
        strokeWidth={1.5}
      />
      <circle cx={508} cy={172} r={4} fill="var(--feat-ink)" />
      <rect x={518} y={169} width={22} height={6} rx={3} fill="var(--feat-ink)" />

      <rect x={228} y={218} width={324} height={10} rx={5} fill="var(--feat-tint)" />
      <rect x={228} y={218} width={216} height={10} rx={5} fill="var(--feat-ink)" />
      <circle
        cx={336}
        cy={223}
        r={6}
        fill="var(--feat-surface)"
        stroke="var(--feat-ink)"
        strokeWidth={2}
      />
      <circle
        cx={444}
        cy={223}
        r={6}
        fill="var(--feat-surface)"
        stroke="var(--feat-ink)"
        strokeWidth={2}
      />

      <rect
        x={228}
        y={252}
        width={324}
        height={52}
        rx={12}
        fill="var(--feat-paper)"
        stroke="var(--feat-soft)"
        strokeWidth={2}
      />
      <circle cx={256} cy={278} r={12} fill="var(--feat-green)" />
      <path
        d="M 251 278 L 254.5 281.5 L 262 274"
        stroke="var(--feat-surface)"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={2}
      />
      <rect
        x={282}
        y={269}
        width={150}
        height={10}
        rx={5}
        fill="var(--feat-slate)"
        fillOpacity={0.8}
      />
      <rect x={282} y={285} width={95} height={8} rx={4} fill="var(--feat-line)" />

      <rect
        x={228}
        y={318}
        width={324}
        height={52}
        rx={12}
        fill="var(--feat-tint)"
        stroke="var(--feat-mid)"
        strokeWidth={2}
      />
      <circle cx={256} cy={344} r={12} fill="var(--feat-ink)" />
      <circle cx={256} cy={344} r={4} fill="var(--feat-surface)" />
      <rect x={282} y={335} width={175} height={10} rx={5} fill="var(--feat-ink)" />
      <rect x={282} y={351} width={110} height={8} rx={4} fill="var(--feat-mid)" />

      <rect
        x={228}
        y={384}
        width={324}
        height={52}
        rx={12}
        fill="var(--feat-surface)"
        stroke="var(--feat-soft)"
        strokeWidth={2}
      />
      <circle
        cx={256}
        cy={410}
        r={12}
        fill="var(--feat-tint)"
        stroke="var(--feat-line)"
        strokeWidth={2}
      />
      <rect x={282} y={401} width={135} height={10} rx={5} fill="var(--feat-line)" />
      <rect x={282} y={417} width={80} height={8} rx={4} fill="var(--feat-soft)" />

      <rect
        x={520}
        y={54}
        width={228}
        height={132}
        rx={16}
        fill="var(--feat-surface)"
        stroke="var(--feat-line)"
        strokeWidth={2}
      />
      <rect x={538} y={72} width={192} height={64} rx={10} fill="var(--feat-tint)" />
      <path d="M 538 116 L 605 94 L 668 118 L 730 88" stroke="var(--feat-mid)" strokeWidth={2} />
      <circle cx={634} cy={100} r={14} fill="var(--feat-ink)" />
      <circle cx={634} cy={100} r={5} fill="var(--feat-surface)" />
      <rect
        x={538}
        y={150}
        width={110}
        height={10}
        rx={5}
        fill="var(--feat-slate)"
        fillOpacity={0.8}
      />
      <rect x={538} y={166} width={72} height={8} rx={4} fill="var(--feat-line)" />

      <rect
        x={44}
        y={424}
        width={244}
        height={164}
        rx={16}
        fill="var(--feat-surface)"
        stroke="var(--feat-line)"
        strokeWidth={2}
      />
      <rect
        x={64}
        y={444}
        width={96}
        height={72}
        rx={10}
        fill="var(--feat-tint)"
        stroke="var(--feat-soft)"
        strokeWidth={1.5}
      />
      <circle cx={90} cy={466} r={10} fill="var(--feat-mid)" />
      <path
        d="M 64 516 L 94 484 L 118 504 L 138 488 L 160 516 Z"
        fill="var(--feat-ink)"
        fillOpacity={0.85}
      />
      <rect
        x={174}
        y={444}
        width={94}
        height={72}
        rx={10}
        fill="var(--feat-paper)"
        stroke="var(--feat-soft)"
        strokeWidth={1.5}
      />
      <path
        d="M 186 488 C 194 468, 206 502, 218 476 C 228 458, 238 494, 254 474"
        stroke="var(--feat-ink)"
        strokeLinecap="round"
        strokeWidth={2}
      />
      <rect
        x={64}
        y={532}
        width={120}
        height={10}
        rx={5}
        fill="var(--feat-slate)"
        fillOpacity={0.75}
      />
      <rect x={64} y={550} width={78} height={8} rx={4} fill="var(--feat-line)" />
      <circle cx={256} cy={544} r={10} fill="var(--feat-green)" />
      <path
        d="M 251.5 544 L 254.5 547 L 260.5 541"
        stroke="var(--feat-surface)"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={2}
      />

      <rect
        x={498}
        y={444}
        width={252}
        height={148}
        rx={16}
        fill="var(--feat-surface)"
        stroke="var(--feat-line)"
        strokeWidth={2}
      />
      <rect
        x={520}
        y={464}
        width={96}
        height={10}
        rx={5}
        fill="var(--feat-slate)"
        fillOpacity={0.8}
      />
      <rect x={688} y={464} width={40} height={10} rx={5} fill="var(--feat-mid)" />
      {HERO_GRID.map((tone, cell) => {
        const col = cell % 7;
        const row = Math.floor(cell / 7);
        const outlined = cell === 24;
        return (
          <rect
            key={cell}
            x={520 + col * 30}
            y={490 + row * 24}
            width={20}
            height={16}
            rx={4}
            fill={CELL_FILL[tone]}
            {...(outlined ? { stroke: "var(--feat-mid)", strokeWidth: 1.5 } : {})}
          />
        );
      })}
    </svg>
  );
}
