import { useId } from "react";
import styles from "./FeaturesTeamArt.module.css";

const CELL_FILL = {
  ink: "var(--feat-ink)",
  mid: "var(--feat-mid)",
  tint: "var(--feat-tint)",
  green: "var(--feat-green)",
} as const;

type CellTone = keyof typeof CELL_FILL;

const TEAM_GRID: CellTone[] = [
  "ink",
  "ink",
  "mid",
  "ink",
  "ink",
  "tint",
  "ink",
  "green",
  "ink",
  "ink",
  "mid",
  "tint",
  "ink",
  "ink",
  "ink",
  "mid",
  "ink",
  "tint",
  "ink",
  "ink",
  "tint",
  "tint",
  "tint",
  "tint",
];

/**
 * Employees band background: a very faint dot grid. Decorative only, so
 * screen readers skip it.
 */
export function FeaturesTeamBackdrop() {
  const dotId = `feat-team-dots-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;

  return (
    <svg
      className={styles.backdrop}
      xmlns="http://www.w3.org/2000/svg"
      width={1440}
      height={760}
      viewBox="0 0 1440 760"
      fill="none"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <pattern id={dotId} width={28} height={28} patternUnits="userSpaceOnUse">
          <circle cx={2} cy={2} r={1.2} fill="var(--feat-line)" fillOpacity={0.45} />
        </pattern>
      </defs>
      <rect width={1440} height={760} fill={`url(#${dotId})`} />
    </svg>
  );
}

/**
 * Employees scene: a phone with a four-step checklist and action button,
 * flanked by a location card, a photo and signature proof card, and a
 * monthly attendance grid.
 */
export function FeaturesTeamArt() {
  return (
    <svg
      className={styles.art}
      xmlns="http://www.w3.org/2000/svg"
      width={800}
      height={680}
      viewBox="0 0 800 680"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <rect width={800} height={680} fill="var(--feat-tint)" />
      <circle
        cx={400}
        cy={340}
        r={280}
        stroke="var(--feat-mid)"
        strokeOpacity={0.25}
        strokeWidth={2}
      />
      <path
        d="M 180 180 C 230 140, 270 150, 300 180"
        stroke="var(--feat-ink)"
        strokeDasharray="5 5"
        strokeWidth={2}
      />
      <path d="M 520 460 C 570 480, 610 470, 640 440" stroke="var(--feat-mid)" strokeWidth={2} />

      <rect
        x={240}
        y={76}
        width={320}
        height={528}
        rx={36}
        fill="var(--feat-surface)"
        stroke="var(--feat-line)"
        strokeWidth={2}
      />
      <rect x={360} y={94} width={80} height={8} rx={4} fill="var(--feat-soft)" />
      <rect x={268} y={128} width={130} height={14} rx={7} fill="var(--feat-ink)" />
      <rect x={268} y={152} width={86} height={8} rx={4} fill="var(--feat-line)" />

      <rect
        x={268}
        y={184}
        width={264}
        height={64}
        rx={14}
        fill="var(--feat-paper)"
        stroke="var(--feat-soft)"
        strokeWidth={2}
      />
      <circle cx={296} cy={216} r={12} fill="var(--feat-green)" />
      <path
        d="M 291 216 L 294.5 219.5 L 301.5 212.5"
        stroke="var(--feat-surface)"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={2}
      />
      <rect
        x={322}
        y={206}
        width={140}
        height={10}
        rx={5}
        fill="var(--feat-slate)"
        fillOpacity={0.8}
      />
      <rect x={322} y={224} width={90} height={8} rx={4} fill="var(--feat-line)" />

      <rect
        x={268}
        y={264}
        width={264}
        height={64}
        rx={14}
        fill="var(--feat-tint)"
        stroke="var(--feat-mid)"
        strokeWidth={2}
      />
      <circle cx={296} cy={296} r={12} fill="var(--feat-ink)" />
      <circle cx={296} cy={296} r={4} fill="var(--feat-surface)" />
      <rect x={322} y={286} width={160} height={10} rx={5} fill="var(--feat-ink)" />
      <rect x={322} y={304} width={110} height={8} rx={4} fill="var(--feat-mid)" />

      <rect
        x={268}
        y={344}
        width={264}
        height={64}
        rx={14}
        fill="var(--feat-surface)"
        stroke="var(--feat-soft)"
        strokeWidth={2}
      />
      <circle
        cx={296}
        cy={376}
        r={12}
        fill="var(--feat-tint)"
        stroke="var(--feat-line)"
        strokeWidth={2}
      />
      <rect x={322} y={366} width={130} height={10} rx={5} fill="var(--feat-line)" />
      <rect x={322} y={384} width={80} height={8} rx={4} fill="var(--feat-soft)" />

      <rect
        x={268}
        y={424}
        width={264}
        height={64}
        rx={14}
        fill="var(--feat-surface)"
        stroke="var(--feat-soft)"
        strokeWidth={2}
      />
      <circle
        cx={296}
        cy={456}
        r={12}
        fill="var(--feat-tint)"
        stroke="var(--feat-line)"
        strokeWidth={2}
      />
      <rect x={322} y={446} width={145} height={10} rx={5} fill="var(--feat-line)" />
      <rect x={322} y={464} width={95} height={8} rx={4} fill="var(--feat-soft)" />

      <rect x={268} y={514} width={264} height={48} rx={14} fill="var(--feat-ink)" />
      <rect x={348} y={534} width={104} height={8} rx={4} fill="var(--feat-surface)" />

      <rect
        x={48}
        y={88}
        width={212}
        height={116}
        rx={16}
        fill="var(--feat-surface)"
        stroke="var(--feat-line)"
        strokeWidth={2}
      />
      <circle
        cx={88}
        cy={134}
        r={18}
        fill="var(--feat-tint)"
        stroke="var(--feat-mid)"
        strokeWidth={2}
      />
      <circle cx={88} cy={134} r={7} fill="var(--feat-ink)" />
      <rect
        x={120}
        y={122}
        width={112}
        height={10}
        rx={5}
        fill="var(--feat-slate)"
        fillOpacity={0.8}
      />
      <rect x={120} y={140} width={76} height={8} rx={4} fill="var(--feat-line)" />
      <rect x={68} y={172} width={172} height={12} rx={6} fill="var(--feat-tint)" />

      <rect
        x={524}
        y={404}
        width={228}
        height={148}
        rx={16}
        fill="var(--feat-surface)"
        stroke="var(--feat-line)"
        strokeWidth={2}
      />
      <rect
        x={544}
        y={424}
        width={84}
        height={64}
        rx={10}
        fill="var(--feat-tint)"
        stroke="var(--feat-soft)"
        strokeWidth={1.5}
      />
      <circle cx={566} cy={444} r={8} fill="var(--feat-mid)" />
      <path
        d="M 544 488 L 570 462 L 592 478 L 610 464 L 628 488 Z"
        fill="var(--feat-ink)"
        fillOpacity={0.85}
      />
      <rect
        x={640}
        y={424}
        width={92}
        height={64}
        rx={10}
        fill="var(--feat-paper)"
        stroke="var(--feat-soft)"
        strokeWidth={1.5}
      />
      <path
        d="M 652 462 C 662 444, 674 474, 686 452 C 696 436, 706 468, 720 450"
        stroke="var(--feat-ink)"
        strokeLinecap="round"
        strokeWidth={2}
      />
      <rect
        x={544}
        y={506}
        width={124}
        height={10}
        rx={5}
        fill="var(--feat-slate)"
        fillOpacity={0.8}
      />
      <circle cx={716} cy={511} r={10} fill="var(--feat-green)" />
      <path
        d="M 711.5 511 L 714.5 514 L 720.5 508"
        stroke="var(--feat-surface)"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={2}
      />

      <rect
        x={48}
        y={452}
        width={224}
        height={144}
        rx={16}
        fill="var(--feat-surface)"
        stroke="var(--feat-line)"
        strokeWidth={2}
      />
      <rect
        x={68}
        y={472}
        width={92}
        height={10}
        rx={5}
        fill="var(--feat-slate)"
        fillOpacity={0.8}
      />
      {TEAM_GRID.map((tone, cell) => {
        const col = cell % 6;
        const row = Math.floor(cell / 6);
        const outlined = cell === 20;
        return (
          <rect
            key={cell}
            x={68 + col * 28}
            y={496 + row * 22}
            width={20}
            height={14}
            rx={4}
            fill={CELL_FILL[tone]}
            {...(outlined ? { stroke: "var(--feat-mid)", strokeWidth: 1.5 } : {})}
          />
        );
      })}
    </svg>
  );
}
