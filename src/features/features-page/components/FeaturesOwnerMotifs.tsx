import type { ReactNode } from "react";
import styles from "./FeaturesOwnerMotifs.module.css";

function MotifFrame({ children }: { children: ReactNode }) {
  return (
    <svg
      className={styles.motif}
      xmlns="http://www.w3.org/2000/svg"
      width={220}
      height={72}
      viewBox="0 0 220 72"
      fill="none"
      preserveAspectRatio="xMidYMid meet"
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  );
}

const MOTIFS: Array<() => ReactNode> = [
  // 0: job with tag and assignment row
  () => (
    <MotifFrame>
      <rect
        x={92}
        y={14}
        width={44}
        height={16}
        rx={8}
        fill="var(--feat-surface)"
        stroke="var(--feat-line)"
        strokeWidth={1.5}
      />
      <rect x={144} y={14} width={56} height={16} rx={8} fill="var(--feat-mid)" />
      <rect
        x={92}
        y={38}
        width={108}
        height={18}
        rx={9}
        fill="var(--feat-surface)"
        stroke="var(--feat-line)"
        strokeWidth={1.5}
      />
      <circle cx={106} cy={47} r={4} fill="var(--feat-ink)" />
      <rect x={116} y={44} width={64} height={6} rx={3} fill="var(--feat-line)" />
    </MotifFrame>
  ),
  // 1: three status rows
  () => (
    <MotifFrame>
      <rect
        x={88}
        y={12}
        width={116}
        height={14}
        rx={7}
        fill="var(--feat-surface)"
        stroke="var(--feat-line)"
        strokeWidth={1.5}
      />
      <circle cx={100} cy={19} r={3} fill="var(--feat-green)" />
      <rect x={110} y={16} width={56} height={6} rx={3} fill="var(--feat-line)" />
      <rect
        x={88}
        y={31}
        width={116}
        height={14}
        rx={7}
        fill="var(--feat-surface)"
        stroke="var(--feat-mid)"
        strokeWidth={1.5}
      />
      <circle cx={100} cy={38} r={3} fill="var(--feat-ink)" />
      <rect x={110} y={35} width={68} height={6} rx={3} fill="var(--feat-mid)" />
      <rect
        x={88}
        y={50}
        width={116}
        height={14}
        rx={7}
        fill="var(--feat-surface)"
        stroke="var(--feat-line)"
        strokeWidth={1.5}
      />
      <circle cx={100} cy={57} r={3} fill="var(--feat-line)" />
      <rect x={110} y={54} width={44} height={6} rx={3} fill="var(--feat-soft)" />
    </MotifFrame>
  ),
  // 2: route line with location ring
  () => (
    <MotifFrame>
      <path d="M 70 58 L 118 32 L 160 52 L 210 22" stroke="var(--feat-mid)" strokeWidth={2} />
      <circle cx={152} cy={34} r={14} fill="var(--feat-ink)" />
      <circle cx={152} cy={34} r={5} fill="var(--feat-surface)" />
      <circle
        cx={152}
        cy={34}
        r={24}
        stroke="var(--feat-mid)"
        strokeOpacity={0.4}
        strokeWidth={1.5}
      />
    </MotifFrame>
  ),
  // 3: dashed route with arrowhead
  () => (
    <MotifFrame>
      <path
        d="M 86 52 C 110 52, 118 22, 146 22 L 184 22"
        stroke="var(--feat-ink)"
        strokeDasharray="5 4"
        strokeWidth={2}
      />
      <circle cx={86} cy={52} r={5} fill="var(--feat-mid)" />
      <circle cx={184} cy={22} r={7} fill="var(--feat-ink)" />
      <path
        d="M 178 16 L 186 22 L 178 28"
        stroke="var(--feat-surface)"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={2}
      />
    </MotifFrame>
  ),
  // 4: three people dots and two skill pills
  () => (
    <MotifFrame>
      <circle cx={104} cy={28} r={10} fill="var(--feat-mid)" />
      <circle cx={132} cy={28} r={10} fill="var(--feat-ink)" />
      <circle
        cx={160}
        cy={28}
        r={10}
        fill="var(--feat-surface)"
        stroke="var(--feat-line)"
        strokeWidth={1.5}
      />
      <rect
        x={92}
        y={46}
        width={38}
        height={12}
        rx={6}
        fill="var(--feat-surface)"
        stroke="var(--feat-line)"
        strokeWidth={1.5}
      />
      <rect x={136} y={46} width={46} height={12} rx={6} fill="var(--feat-mid)" />
    </MotifFrame>
  ),
  // 5: bell ripple rings with notification pill
  () => (
    <MotifFrame>
      <circle
        cx={148}
        cy={36}
        r={24}
        stroke="var(--feat-mid)"
        strokeOpacity={0.4}
        strokeWidth={1.5}
      />
      <circle
        cx={148}
        cy={36}
        r={15}
        stroke="var(--feat-ink)"
        strokeOpacity={0.6}
        strokeWidth={1.5}
      />
      <rect
        x={104}
        y={24}
        width={88}
        height={24}
        rx={12}
        fill="var(--feat-surface)"
        stroke="var(--feat-line)"
        strokeWidth={1.5}
      />
      <circle cx={118} cy={36} r={5} fill="var(--feat-ink)" />
      <rect x={128} y={33} width={48} height={6} rx={3} fill="var(--feat-mid)" />
    </MotifFrame>
  ),
  // 6: PDF report sheet
  () => (
    <MotifFrame>
      <rect
        x={110}
        y={10}
        width={56}
        height={52}
        rx={8}
        fill="var(--feat-surface)"
        stroke="var(--feat-line)"
        strokeWidth={1.5}
      />
      <rect x={120} y={20} width={36} height={6} rx={3} fill="var(--feat-ink)" />
      <rect x={120} y={32} width={28} height={5} rx={2.5} fill="var(--feat-line)" />
      <rect x={120} y={42} width={36} height={5} rx={2.5} fill="var(--feat-line)" />
      <rect x={120} y={52} width={20} height={5} rx={2.5} fill="var(--feat-mid)" />
    </MotifFrame>
  ),
  // 7: clock with two time pills
  () => (
    <MotifFrame>
      <circle
        cx={120}
        cy={36}
        r={18}
        fill="var(--feat-surface)"
        stroke="var(--feat-line)"
        strokeWidth={1.5}
      />
      <path
        d="M 120 26 L 120 36 L 128 36"
        stroke="var(--feat-ink)"
        strokeLinecap="round"
        strokeWidth={2}
      />
      <rect x={150} y={20} width={44} height={12} rx={6} fill="var(--feat-ink)" />
      <rect
        x={150}
        y={38}
        width={44}
        height={12}
        rx={6}
        fill="var(--feat-surface)"
        stroke="var(--feat-mid)"
        strokeWidth={1.5}
      />
    </MotifFrame>
  ),
  // 8: two daily attendance tiles
  () => (
    <MotifFrame>
      <rect
        x={92}
        y={16}
        width={48}
        height={40}
        rx={8}
        fill="var(--feat-surface)"
        stroke="var(--feat-line)"
        strokeWidth={1.5}
      />
      <circle cx={104} cy={28} r={4} fill="var(--feat-green)" />
      <rect x={100} y={38} width={32} height={6} rx={3} fill="var(--feat-mid)" />
      <rect
        x={148}
        y={16}
        width={48}
        height={40}
        rx={8}
        fill="var(--feat-surface)"
        stroke="var(--feat-line)"
        strokeWidth={1.5}
      />
      <circle cx={160} cy={28} r={4} fill="var(--feat-ink)" />
      <rect x={156} y={38} width={32} height={6} rx={3} fill="var(--feat-line)" />
    </MotifFrame>
  ),
  // 9: monthly calendar grid
  () => (
    <MotifFrame>
      <rect
        x={96}
        y={14}
        width={100}
        height={44}
        rx={8}
        fill="var(--feat-surface)"
        stroke="var(--feat-line)"
        strokeWidth={1.5}
      />
      <rect x={106} y={22} width={14} height={10} rx={3} fill="var(--feat-ink)" />
      <rect x={124} y={22} width={14} height={10} rx={3} fill="var(--feat-ink)" />
      <rect x={142} y={22} width={14} height={10} rx={3} fill="var(--feat-mid)" />
      <rect x={160} y={22} width={14} height={10} rx={3} fill="var(--feat-ink)" />
      <rect x={106} y={38} width={14} height={10} rx={3} fill="var(--feat-green)" />
      <rect x={124} y={38} width={14} height={10} rx={3} fill="var(--feat-ink)" />
      <rect x={142} y={38} width={14} height={10} rx={3} fill="var(--feat-ink)" />
      <rect x={160} y={38} width={14} height={10} rx={3} fill="var(--feat-tint)" />
    </MotifFrame>
  ),
  // 10: corrected attendance card with check badge
  () => (
    <MotifFrame>
      <rect
        x={96}
        y={18}
        width={100}
        height={36}
        rx={8}
        fill="var(--feat-surface)"
        stroke="var(--feat-line)"
        strokeWidth={1.5}
      />
      <rect
        x={108}
        y={30}
        width={44}
        height={12}
        rx={6}
        fill="var(--feat-tint)"
        stroke="var(--feat-mid)"
        strokeWidth={1.5}
      />
      <circle cx={174} cy={36} r={8} fill="var(--feat-ink)" />
      <path
        d="M 170 36 L 173 39 L 178 33"
        stroke="var(--feat-surface)"
        strokeLinecap="round"
        strokeWidth={1.5}
      />
    </MotifFrame>
  ),
  // 11: approved leave card
  () => (
    <MotifFrame>
      <rect
        x={96}
        y={16}
        width={100}
        height={40}
        rx={8}
        fill="var(--feat-surface)"
        stroke="var(--feat-line)"
        strokeWidth={1.5}
      />
      <circle cx={114} cy={36} r={8} fill="var(--feat-green)" />
      <path
        d="M 110.5 36 L 113 38.5 L 117.5 33.5"
        stroke="var(--feat-surface)"
        strokeLinecap="round"
        strokeWidth={1.5}
      />
      <rect x={132} y={28} width={52} height={7} rx={3.5} fill="var(--feat-ink)" />
      <rect x={132} y={40} width={36} height={6} rx={3} fill="var(--feat-line)" />
    </MotifFrame>
  ),
];

/** Decorative 220x72 motif for an owners card (0..11); out-of-range renders nothing. */
export function OwnerMotif({ index }: { index: number }) {
  const render = MOTIFS[index];
  return render ? render() : null;
}
