import { useId } from "react";
import type { ReactNode } from "react";
import styles from "./RunsNoticeArt.module.css";

/**
 * The three notice strips' own scenes, one per section and none reused: the
 * ESIC return leaving the desk, the people left out of a run standing apart,
 * and the notes the run raised. Single-weight outline in the console's blue
 * at watermark strength, wide and short so each fills the strip's empty
 * middle instead of leaving it blank. Decoration only; the strip's own words
 * carry the meaning.
 */
export type NoticeArtKind = "esi" | "skipped" | "messages";

export function RunsNoticeArt({ kind }: { kind: NoticeArtKind }) {
  const uid = useId();
  const filterId = `${uid}-sketch`;
  return (
    <span className={styles.art} aria-hidden="true">
      <svg viewBox="0 0 240 56" focusable="false" preserveAspectRatio="xMaxYMid meet">
        <defs>
          <filter id={filterId} x="-5%" y="-10%" width="110%" height="120%">
            <feTurbulence type="fractalNoise" baseFrequency="0.05" numOctaves="2" seed="5" />
            <feDisplacementMap in="SourceGraphic" scale="3" />
          </filter>
        </defs>
        <g filter={`url(#${filterId})`}>{SCENES[kind]}</g>
      </svg>
    </span>
  );
}

const SCENES: Record<NoticeArtKind, ReactNode> = {
  // The month's return: a filed sheet with its seal, and the file going down.
  esi: (
    <>
      <g transform="rotate(-4 40 28)">
        <rect className={styles.tint} x="14" y="8" width="48" height="40" rx="5" />
        <rect className={styles.tint} x="22" y="15" width="26" height="6" rx="3" />
        <path className={styles.line} d="M22 28h32" />
        <path className={styles.line} d="M22 36h20" />
      </g>
      <circle className={styles.tint} cx="58" cy="42" r="6" />
      <path className={styles.line} d="M122 8v19" />
      <path className={styles.head} d="M114 20l8 8 8-8" />
      <path className={styles.line} d="M96 32v6a5 5 0 0 0 5 5h42a5 5 0 0 0 5-5v-6" />
      <path className={styles.line} d="M178 22h46" />
      <path className={styles.line} d="M178 32h30" />
      <circle className={styles.solid} cx="220" cy="32" r="2.5" />
    </>
  ),

  // The people left out: two on the run's line, one stepped away from it.
  skipped: (
    <>
      <path className={styles.dashed} d="M12 46h216" />
      <circle className={styles.line} cx="52" cy="22" r="8" />
      <path className={styles.line} d="M38 44c0-9 6-14 14-14s14 5 14 14" />
      <circle className={styles.line} cx="98" cy="22" r="8" />
      <path className={styles.line} d="M84 44c0-9 6-14 14-14s14 5 14 14" />
      <path className={styles.dashed} d="M136 44c0-9 6-14 14-14s14 5 14 14" />
      <circle className={styles.dashed} cx="150" cy="17" r="8" />
      <path className={styles.dashed} d="M176 8l18-4" />
      <circle className={styles.solid} cx="208" cy="34" r="2.5" />
    </>
  ),

  // The notes the run raised: one open memo, one behind it.
  messages: (
    <>
      <path
        className={styles.tint}
        d="M132 10h76a6 6 0 0 1 6 6v16a6 6 0 0 1-6 6h-40l-10 12 2-12h-28a6 6 0 0 1-6-6V16a6 6 0 0 1 6-6z"
      />
      <path
        className={styles.tint}
        d="M18 16h86a7 7 0 0 1 7 7v18a7 7 0 0 1-7 7H58l-12 12 3-12H18a7 7 0 0 1-7-7V23a7 7 0 0 1 7-7z"
      />
      <path className={styles.line} d="M26 28h62" />
      <path className={styles.line} d="M26 38h44" />
      <circle className={styles.tint} cx="148" cy="44" r="7" />
      <path className={styles.line} d="M148 41v4" />
      <circle className={styles.solid} cx="148" cy="48.5" r="1.4" />
      <circle className={styles.solid} cx="88" cy="8" r="2.5" />
    </>
  ),
};
