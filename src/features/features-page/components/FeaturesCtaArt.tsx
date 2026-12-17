import { useId } from "react";
import styles from "./FeaturesCtaArt.module.css";

/**
 * Decorative line art behind the CTA panel: concentric arcs, a diagonal route
 * with ring nodes, a corner dot grid, and two pill outlines. Hidden from
 * screen readers and in forced-colors mode.
 */
export function FeaturesCtaArt() {
  const dotId = `feat-cta-dots-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;

  return (
    <svg
      className={styles.art}
      xmlns="http://www.w3.org/2000/svg"
      width={1200}
      height={440}
      viewBox="0 0 1200 440"
      fill="none"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <pattern id={dotId} width={24} height={24} patternUnits="userSpaceOnUse">
          <circle cx={2} cy={2} r={1.5} fill="var(--feat-on)" fillOpacity={0.22} />
        </pattern>
      </defs>
      <rect x={24} y={24} width={192} height={144} fill={`url(#${dotId})`} />
      <circle
        cx={150}
        cy={80}
        r={180}
        stroke="var(--feat-on)"
        strokeOpacity={0.22}
        strokeWidth={1.5}
      />
      <circle
        cx={150}
        cy={80}
        r={110}
        stroke="var(--feat-on)"
        strokeOpacity={0.2}
        strokeWidth={1.5}
      />
      <circle
        cx={1050}
        cy={360}
        r={210}
        stroke="var(--feat-on)"
        strokeOpacity={0.22}
        strokeWidth={1.5}
      />
      <circle
        cx={1050}
        cy={360}
        r={130}
        stroke="var(--feat-on)"
        strokeOpacity={0.2}
        strokeWidth={1.5}
      />
      <path
        d="M 0 340 L 350 140 L 720 290 L 1200 70"
        stroke="var(--feat-on)"
        strokeOpacity={0.22}
        strokeWidth={1.5}
      />
      <circle
        cx={350}
        cy={140}
        r={8}
        stroke="var(--feat-on)"
        strokeOpacity={0.25}
        strokeWidth={2}
      />
      <circle
        cx={720}
        cy={290}
        r={8}
        stroke="var(--feat-on)"
        strokeOpacity={0.25}
        strokeWidth={2}
      />
      <rect
        x={960}
        y={54}
        width={110}
        height={28}
        rx={14}
        stroke="var(--feat-on)"
        strokeOpacity={0.22}
        strokeWidth={1.5}
      />
      <rect
        x={80}
        y={340}
        width={90}
        height={24}
        rx={12}
        stroke="var(--feat-on)"
        strokeOpacity={0.22}
        strokeWidth={1.5}
      />
    </svg>
  );
}
