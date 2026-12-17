import type { ReactNode } from "react";
import styles from "./FeaturesPlatformMotifs.module.css";

function MotifFrame({ children }: { children: ReactNode }) {
  return (
    <svg
      className={styles.motif}
      xmlns="http://www.w3.org/2000/svg"
      width={340}
      height={132}
      viewBox="0 0 340 132"
      fill="none"
      preserveAspectRatio="xMidYMid meet"
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  );
}

const KEYPAD_DOTS: Array<{ cx: number; cy: number; active?: boolean }> = [
  { cx: 146, cy: 70 },
  { cx: 170, cy: 70 },
  { cx: 194, cy: 70 },
  { cx: 146, cy: 84 },
  { cx: 170, cy: 84, active: true },
  { cx: 194, cy: 84 },
  { cx: 146, cy: 98 },
  { cx: 170, cy: 98 },
  { cx: 194, cy: 98 },
];

const MOTIFS: Array<() => ReactNode> = [
  // 0: phone with six-code boxes and a keypad
  () => (
    <MotifFrame>
      <rect
        x={114}
        y={14}
        width={112}
        height={104}
        rx={16}
        fill="var(--feat-surface)"
        stroke="var(--feat-line)"
        strokeWidth={2}
      />
      <rect
        x={126}
        y={34}
        width={12}
        height={16}
        rx={3}
        fill="var(--feat-tint)"
        stroke="var(--feat-ink)"
        strokeWidth={1.5}
      />
      <rect
        x={142}
        y={34}
        width={12}
        height={16}
        rx={3}
        fill="var(--feat-tint)"
        stroke="var(--feat-ink)"
        strokeWidth={1.5}
      />
      <rect
        x={158}
        y={34}
        width={12}
        height={16}
        rx={3}
        fill="var(--feat-tint)"
        stroke="var(--feat-ink)"
        strokeWidth={1.5}
      />
      <rect
        x={174}
        y={34}
        width={12}
        height={16}
        rx={3}
        fill="var(--feat-tint)"
        stroke="var(--feat-mid)"
        strokeWidth={1.5}
      />
      <rect
        x={190}
        y={34}
        width={12}
        height={16}
        rx={3}
        fill="var(--feat-tint)"
        stroke="var(--feat-line)"
        strokeWidth={1.5}
      />
      <rect
        x={206}
        y={34}
        width={12}
        height={16}
        rx={3}
        fill="var(--feat-tint)"
        stroke="var(--feat-line)"
        strokeWidth={1.5}
      />
      {KEYPAD_DOTS.map((dot, index) => (
        <circle
          key={index}
          cx={dot.cx}
          cy={dot.cy}
          r={3}
          fill={dot.active ? "var(--feat-ink)" : "var(--feat-line)"}
        />
      ))}
    </MotifFrame>
  ),
  // 1: broadcast arcs with two overlapping live-update cards
  () => (
    <MotifFrame>
      <circle
        cx={170}
        cy={66}
        r={52}
        stroke="var(--feat-mid)"
        strokeOpacity={0.35}
        strokeWidth={1.5}
      />
      <circle
        cx={170}
        cy={66}
        r={36}
        stroke="var(--feat-ink)"
        strokeDasharray="4 4"
        strokeOpacity={0.45}
        strokeWidth={1.5}
      />
      <rect
        x={92}
        y={34}
        width={96}
        height={44}
        rx={10}
        fill="var(--feat-surface)"
        stroke="var(--feat-line)"
        strokeWidth={1.5}
      />
      <rect x={104} y={48} width={52} height={7} rx={3.5} fill="var(--feat-mid)" />
      <rect x={104} y={61} width={34} height={6} rx={3} fill="var(--feat-soft)" />
      <rect
        x={152}
        y={54}
        width={96}
        height={44}
        rx={10}
        fill="var(--feat-surface)"
        stroke="var(--feat-ink)"
        strokeWidth={1.5}
      />
      <circle cx={168} cy={70} r={5} fill="var(--feat-ink)" />
      <rect
        x={180}
        y={67}
        width={52}
        height={6}
        rx={3}
        fill="var(--feat-slate)"
        fillOpacity={0.8}
      />
      <rect x={164} y={81} width={44} height={6} rx={3} fill="var(--feat-line)" />
    </MotifFrame>
  ),
  // 2: three stacked company rows with a dashed divider
  () => (
    <MotifFrame>
      <rect
        x={86}
        y={20}
        width={168}
        height={26}
        rx={8}
        fill="var(--feat-surface)"
        stroke="var(--feat-line)"
        strokeWidth={1.5}
      />
      <circle cx={102} cy={33} r={4} fill="var(--feat-ink)" />
      <rect x={114} y={30} width={64} height={6} rx={3} fill="var(--feat-mid)" />
      <line
        x1={76}
        y1={53}
        x2={264}
        y2={53}
        stroke="var(--feat-line)"
        strokeDasharray="4 4"
        strokeWidth={1.5}
      />
      <rect
        x={86}
        y={60}
        width={168}
        height={26}
        rx={8}
        fill="var(--feat-surface)"
        stroke="var(--feat-line)"
        strokeWidth={1.5}
      />
      <circle cx={102} cy={73} r={4} fill="var(--feat-mid)" />
      <rect x={114} y={70} width={76} height={6} rx={3} fill="var(--feat-line)" />
      <rect
        x={86}
        y={94}
        width={168}
        height={22}
        rx={8}
        fill="var(--feat-surface)"
        stroke="var(--feat-line)"
        strokeWidth={1.5}
      />
      <circle cx={102} cy={105} r={4} fill="var(--feat-line)" />
      <rect x={114} y={102} width={52} height={6} rx={3} fill="var(--feat-soft)" />
    </MotifFrame>
  ),
];

/** Decorative 340x132 diagram for a platform card (0..2); out-of-range renders nothing. */
export function PlatformMotif({ index }: { index: number }) {
  const render = MOTIFS[index];
  return render ? render() : null;
}
