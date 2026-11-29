// Hand-drawn glyphs for the App settings page (epic 28). Each was made by its own
// research agent from a "soul" brief, one shared style: stroke line art, round caps,
// one accent per glyph via --icon-accent / --icon-accent-soft. Owner decision W2 (2026-11-29)
// overrides the lucide rule for this page set. Decorative: always aria-hidden.
import type { SVGProps } from "react";
import styles from "./configGlyphs.module.css";

type GlyphProps = { size?: number; className?: string };

export function TabMobileGlyph({ size = 24, className }: GlyphProps) {
  return (
    <svg {...base("0 0 24 24", 1.75, size, className)}>
      <path d="M9 3.3 L16.2 4.4 Q17.7 4.7 17.5 6.2 L15.9 18.9 Q15.7 20.4 14.2 20.2 L7 19.2 Q5.6 19 5.8 17.5 L7.5 4.9 Q7.7 3.2 9 3.3 Z" />
      <path d="M2.7 17.4 Q3.2 14.4 6.2 14.1" />
      <path d="M19.4 10.6 Q20.7 12.8 19.2 15.6" />
      <path
        d="M9.9 12.1 L11.9 9.6 L13.9 12.3"
        style={{ stroke: "var(--icon-accent, currentColor)" }}
      />
      <path d="M10.2 15.2 L13.5 15.6" style={{ stroke: "var(--icon-accent, currentColor)" }} />
    </svg>
  );
}

export function TabPlayGlyph({ size = 24, className }: GlyphProps) {
  return (
    <svg {...base("0 0 24 24", 1.75, size, className)}>
      <path d="M2.6 16.2C8 15.8 15.5 16.5 21.4 16" />
      <path d="M5.2 16.4L4.8 20.8" />
      <path d="M19.1 16.3L19.4 20.8" />
      <path d="M6.1 15.6L5.9 13.1L9.3 12.9L9.1 10.2L12.5 10.1" />
      <path d="M15.9 15.5L16 13.2" />
      <path d="M12.5 15.7V12.6" />
      <path
        style={{ stroke: "var(--icon-accent, currentColor)" }}
        d="M10.4 7.4C12.6 3.6 16.6 2.7 20.6 4.5"
      />
      <path
        style={{ stroke: "var(--icon-accent, currentColor)" }}
        d="M18.3 2.9L20.7 4.5L19.4 6.9"
      />
    </svg>
  );
}

export function TabReviewsGlyph({ size = 24, className }: GlyphProps) {
  return (
    <svg {...base("0 0 24 24", 1.75, size, className)}>
      <path d="M4.6 3.8C8.4 3.5 14.2 3.9 19.4 3.6C20.4 3.6 20.8 4.3 20.8 5.1L20.5 11.2C20.5 12.1 20 12.5 19.2 12.5L5 12.8C4.1 12.8 3.5 12.2 3.5 11.4L3.8 5C3.8 4.3 4 3.9 4.6 3.8Z" />
      <path d="M7 7.6C9 7.4 11.2 7.7 13.6 7.5" />
      <path d="M7 10.2C8.4 10.1 9.6 10.3 11 10.1" />
      <path
        style={{ stroke: "var(--icon-accent, currentColor)" }}
        d="M18 17C14.6 16 10 16.2 6.6 18"
      />
      <path style={{ stroke: "var(--icon-accent, currentColor)" }} d="M9.2 20.2L6.4 18L8.8 15.6" />
      <path style={{ stroke: "var(--icon-accent, currentColor)" }} d="M20.8 17.3L21 17.4" />
    </svg>
  );
}

export function TabSupportGlyph({ size = 24, className }: GlyphProps) {
  return (
    <svg {...base("0 0 24 24", 1.75, size, className)}>
      <path d="M4.8 20.9 L4.5 10.6 C4.5 6.5 8 3.3 12.1 3.2 C16.2 3.3 19.6 6.5 19.4 10.8 L19.3 15" />
      <path d="M2.8 21.1 L21.3 20.8" />
      <path d="M4.7 20.8 L8.1 19.4 L8 9.9 C8 8.2 8.6 7.2 9.6 6.5" />
      <g style={{ stroke: "var(--icon-accent, currentColor)" }}>
        <path d="M13.6 9.4 C14.6 9.2 15.4 9.9 15.3 10.9 C15.2 11.8 14.4 12.3 13.7 12.2 C12.9 12 12.6 10.2 13.6 9.4 Z" />
        <path d="M11.2 18.4 C11.1 16.2 12.4 14.8 14.1 14.8 C15.7 14.9 16.9 16.2 16.8 18.5" />
      </g>
    </svg>
  );
}

export function MinVersionGlyph({ size = 24, className }: GlyphProps) {
  return (
    <svg {...base("0 0 24 24", 1.75, size, className)}>
      <path
        d="M12.4 2.8C12.1 7 12.7 10.5 12.3 14.2C12 17.5 12.6 19.6 12.4 21.4"
        style={{ stroke: "var(--icon-accent, currentColor)" }}
      />
      <path d="M3.2 17.2C4.6 17.5 6 17.1 7.4 17.4" />
      <path d="M4.2 13.2C4.2 11.4 5.4 10.6 6.8 10.7C8.2 10.8 8.9 11.9 8.8 13.3" />
      <path d="M15.6 18.4L18 16.4L15.5 14.4" />
      <path d="M19.4 18.3L21.4 16.5L19.3 14.7" />
      <path d="M15.8 9.9C17.3 10.2 18.6 9.7 20.2 10" />
    </svg>
  );
}

export function BannerGlyph({ size = 24, className }: GlyphProps) {
  return (
    <svg {...base("0 0 24 24", 1.75, size, className)}>
      <path d="M2.4 5.4C7 8.3 16.6 7.7 21.6 4.5" />
      <path d="M8.2 7.5L8 10.3" />
      <path d="M15.7 7.2L15.9 10.1" />
      <path
        d="M6.6 10.4C9 10 14 10.5 17.3 10.1C17.5 12.7 17.1 15.7 17.4 19.3C14.5 19.7 9.5 19.4 6.4 19.7C6.7 16.2 6.3 13.1 6.6 10.4Z"
        style={{ fill: "var(--icon-accent-soft, none)", stroke: "none" }}
      />
      <path
        d="M6.6 10.4C9 10 14 10.5 17.3 10.1C17.5 12.7 17.1 15.7 17.4 19.3C14.5 19.7 9.5 19.4 6.4 19.7C6.7 16.2 6.3 13.1 6.6 10.4Z"
        style={{ stroke: "var(--icon-accent, currentColor)" }}
      />
      <path d="M9.4 13.7H14.6" style={{ stroke: "var(--icon-accent, currentColor)" }} />
      <path d="M9.4 16.5H12.8" style={{ stroke: "var(--icon-accent, currentColor)" }} />
    </svg>
  );
}

export function TimeoutGlyph({ size = 24, className }: GlyphProps) {
  return (
    <svg {...base("0 0 24 24", 1.75, size, className)}>
      <path d="M4.4 6.5C4.2 9.6 4.6 13.8 4.3 17.2" />
      <path d="M19.6 6.8C19.8 9.8 19.4 13.6 19.7 17" />
      <path d="M3.2 20.2C8 20.6 15 19.9 20.8 20.3" />
      <path
        d="M4.4 12.1C7.8 11.7 11.6 12.3 14.6 11.9C16.6 11.7 17.4 10.6 16.5 9.6C15.8 8.9 14.7 9.5 15.2 10.3"
        style={{ stroke: "var(--icon-accent, currentColor)" }}
      />
      <path
        d="M17.2 13.3L18.4 14.3M14.4 14.2L14.9 15.6"
        style={{ stroke: "var(--icon-accent, currentColor)" }}
      />
    </svg>
  );
}

export function RolloutGlyph({ size = 24, className }: GlyphProps) {
  return (
    <svg {...base("0 0 24 24", 1.75, size, className)}>
      <path d="M21.2 3.5C20.7 8 21.5 14.2 21 20.5" />
      <path d="M3 19.2C4.4 17.5 6 17.7 7.6 19.1" />
      <path d="M3.1 13.4C4.5 11.6 6.2 11.9 7.6 13.3S10.6 14.9 12.2 13.1" />
      <path
        style={{ stroke: "var(--icon-accent, currentColor)" }}
        d="M2.9 7.3C4.3 5.5 6 5.8 7.5 7.2S10.5 8.8 12 7C13.5 5.3 15.1 5.7 16.7 7.3"
      />
    </svg>
  );
}

export function VitalsGlyph({ size = 24, className }: GlyphProps) {
  return (
    <svg {...base("0 0 24 24", 1.75, size, className)}>
      <path d="M3.2 5.6C8 5.2 14 6 20.8 5.5" strokeDasharray="0.1 3.6" />
      <path d="M3 3.4C3.1 4.6 2.9 6.6 3.1 7.8" />
      <path d="M2.8 20.4C8 20.7 15 20 21.2 20.3" opacity="0.45" />
      <path
        d="M3 14.8C4.6 14.6 5.6 11.4 7.4 11.4C9.4 11.4 9.9 16.6 12.2 16.4C14.2 16.2 14.8 10.9 16.8 11C18.5 11.1 19.4 14.4 21 14.2"
        style={{ stroke: "var(--icon-accent, currentColor)" }}
      />
    </svg>
  );
}

export function IssuesGlyph({ size = 24, className }: GlyphProps) {
  return (
    <svg {...base("0 0 24 24", 1.75, size, className)}>
      <path d="M10.4 3.5C7 3.1 4.2 3.6 3.9 6.6C3.6 10 3.8 14 4 17.2C4.2 20 6.5 20.8 9.5 20.6C12.5 20.4 16 20.9 18.2 20.3C20.4 19.7 20.3 17 20.2 14C20.1 11 20.5 8.2 19.6 5.8C18.8 3.7 16 3.5 13.9 3.6" />
      <path
        style={{ stroke: "var(--icon-accent, currentColor)" }}
        d="M12.1 3.3C12.6 5.5 11.2 6.6 12 8.8C12.7 10.6 11 11.6 11.6 13.8"
      />
      <path style={{ stroke: "var(--icon-accent, currentColor)" }} d="M10.2 6.3L13.7 5.7" />
      <path style={{ stroke: "var(--icon-accent, currentColor)" }} d="M9.9 11L13.3 10.4" />
    </svg>
  );
}

export function ListingGlyph({ size = 24, className }: GlyphProps) {
  return (
    <svg {...base("0 0 24 24", 1.75, size, className)}>
      <path d="M4.2 3.9C8.4 3.6 15.6 3.7 19.8 4C20.3 8.2 20.2 13.6 19.9 18.1C15.7 18.4 8.6 18.3 4.1 18C3.8 13.8 3.9 8 4.2 3.9Z" />
      <path d="M2 20.6C7 20.9 16.5 20.8 22 20.5" />
      <path d="M4.3 15C8.5 15.3 15.4 15.2 19.8 14.9" />
      <path
        d="M8.2 14.9C7.6 13.2 8.3 11.8 9.4 11.2C10.5 11.8 11.1 13.2 10.6 14.9"
        style={{ stroke: "var(--icon-accent, currentColor)" }}
      />
      <path
        d="M9.5 11.1C9.3 9.9 9.9 9 10.8 8.5"
        style={{ stroke: "var(--icon-accent, currentColor)" }}
      />
      <path d="M14.5 7.2L16.6 7.1" />
      <path d="M14.3 9.6L15.5 9.5" />
    </svg>
  );
}

export function SyncGlyph({ size = 24, className }: GlyphProps) {
  return (
    <svg {...base("0 0 24 24", 1.75, size, className)}>
      <path d="M12 8.9C12 5.2 14 3.2 17 4.5C20.5 6 21.2 11 19.6 15C17.8 19.6 11.5 21.2 7.4 18.2C3.9 15.6 3.4 10.6 6 7.4" />
      <path d="M9.8 10.8C9.9 8.5 14.1 8.6 14.2 10.8" />
      <path d="M9.2 10.9C10.5 11.1 13.5 10.7 14.8 10.9L14 15.3C13.2 16.1 10.8 16 10 15.3Z" />
      <path
        d="M10.4 13.2q.8-.7 1.6 0t1.6 0"
        style={{ stroke: "var(--icon-accent, currentColor)" }}
      />
    </svg>
  );
}

export function StarGlyph({ size = 16, className }: GlyphProps) {
  return (
    <svg {...base("0 0 16 16", 1.75, size, className)}>
      <path
        style={{
          stroke: "var(--icon-accent, currentColor)",
          fill: "var(--icon-accent-soft, none)",
        }}
        d="M8.1 1.7Q9.3 4.5 10.2 5.7Q12.4 6 14.5 6.3Q12.7 8.1 11.7 9.3Q12.1 11.6 12.5 14Q10.2 12.9 8.2 11.8Q6 12.9 3.6 13.9Q4.1 11.6 4.4 9.4Q2.9 8 1.5 6.5Q3.8 6 5.9 5.6Q7.1 3.9 8.3 2.2"
      />
    </svg>
  );
}

export function ReplyGlyph({ size = 20, className }: GlyphProps) {
  return (
    <svg {...base("0 0 20 20", 1.75, size, className)}>
      <path d="M3.6 4.3C4.5 3.4 6.2 3.7 6.4 5C6.6 6.3 5.2 7 4.2 6.5C3.3 6.1 3 5 3.6 4.3Z" />
      <path d="M9 4.9C11.4 4.3 14.2 4.7 15.8 6C17.6 7.5 17.2 10 15.1 11" />
      <path
        style={{ stroke: "var(--icon-accent, currentColor)" }}
        d="M15.1 11C12.6 12.6 9.4 12.2 7 13.6C5.4 14.5 4.9 16.3 6 17C7.1 17.7 8.4 16.8 8.2 15.6"
      />
      <path
        style={{ stroke: "var(--icon-accent, currentColor)" }}
        d="M4.4 9.6C4.3 11 4.6 12 5.4 12.9"
      />
    </svg>
  );
}

export function EmailGlyph({ size = 20, className }: GlyphProps) {
  return (
    <svg {...base("0 0 20 20", 1.75, size, className)}>
      <path d="M7.4 4.6 Q12.5 3.9 17.3 4.3 Q17.7 9.8 17.1 15.3 Q12.4 15.8 7.7 15.6 Q7.2 10 7.4 4.6" />
      <path d="M13.6 4.3 Q13.7 6.2 17.5 6.6" />
      <path d="M10 9 Q12.2 8.6 14.6 9" style={{ stroke: "var(--icon-accent, currentColor)" }} />
      <path
        d="M10 12 Q11.6 11.8 13.2 12.1"
        style={{ stroke: "var(--icon-accent, currentColor)" }}
      />
      <path d="M1.8 7.6 H4.6" />
      <path d="M2.8 10.2 H5" />
      <path d="M1.8 12.9 H4.4" />
    </svg>
  );
}

export function PhoneGlyph({ size = 20, className }: GlyphProps) {
  return (
    <svg {...base("0 0 20 20", 1.75, size, className)}>
      <path d="M14.6 3.7C16.1 3.6 17.3 4.8 17.2 6.3C17.1 7.8 15.9 8.9 14.5 8.8C13.1 8.7 12.1 7.6 12.2 6.2C12.3 4.9 13.3 3.8 14.6 3.7Z" />
      <path d="M10.9 17.3C11 14.6 12.5 11.9 14.7 11.9C17 11.9 18.4 14.4 18.5 17.2" />
      <g style={{ stroke: "var(--icon-accent, currentColor)" }}>
        <path d="M1.8 14.2C3.2 11.4 4.4 15.6 5.8 12.4C7 9.8 7.9 12.8 9.3 10.6" />
        <path d="M10 7.1C9.3 8.1 9.4 9.3 10.1 10.2" />
      </g>
      <path d="M1.9 16.9L1.95 16.9" />
    </svg>
  );
}

export function AnomalyGlyph({ size = 24, className }: GlyphProps) {
  return (
    <svg {...base("0 0 24 24", 1.75, size, className)}>
      <path d="M2.5 18.2C6 17.7 8.6 18.5 11 18C13.4 17.5 15.2 18.4 17.5 18C19.2 17.8 20.4 17.9 21.5 18.1" />
      <path d="M6 21.6C8 21.3 9.5 21.8 11 21.5" />
      <path d="M14.5 21.5C16 21.7 17 21.4 18 21.6" />
      <path
        d="M12 15.4C11.8 13.6 12.2 12.2 12 10.8"
        style={{ stroke: "var(--icon-accent, currentColor)" }}
      />
      <path
        d="M12.1 3.2C14 3.1 15.1 4.5 15 6.2C14.9 7.9 13.7 9.1 12 9C10.2 8.9 9 7.7 9.1 6C9.2 4.4 10.5 3.3 12.1 3.2Z"
        style={{ stroke: "var(--icon-accent, currentColor)" }}
      />
      <path d="M17.6 4.6L19 3.6M18.2 7.2L20 7.1M6.3 4.4L5 3.4" />
    </svg>
  );
}

export function EmptyLockedGlyph({ size = 120, className }: GlyphProps) {
  return (
    <svg {...base("0 0 120 96", 2, size, className)}>
      <path d="M10 82C30 83.5 70 80.5 110 82" />
      <path d="M30 82C28.5 55 30 32 31 16C42 12.5 54 13.5 63 17C64.5 36 63 60 62 82" />
      <path d="M38 28C44 26.5 50 27 55 28C55.5 38 54.5 46 54.5 55" />
      <path d="M53.5 66C54.5 64.5 57 65 56.5 67.5C56 69.5 53.5 69 53.5 66Z" />
      <path d="M76 30C84 28.5 92 30 100 29.5C101.5 35 101 40 100 44.5C92 46 84 44 76 44.5C74.5 39 75.5 34 76 30Z" />
      <path d="M88 31C87.5 36 88 39 90.5 39.5C93 39.5 93 37 91.5 36.5" />
      <path
        d="M86.5 52C86 47.5 93 46.5 93.5 51C94 55.5 87 56 86.5 52Z"
        strokeDasharray="3 3.5"
        style={{ stroke: "var(--icon-accent, currentColor)" }}
      />
      <path
        d="M90 56C89.5 62 90.5 68 90 74M90 66C92 65.5 93 66.5 94.5 66M90 72C91.5 71.5 92.5 72.5 93.5 72"
        strokeDasharray="3 3.5"
        style={{ stroke: "var(--icon-accent, currentColor)" }}
      />
    </svg>
  );
}

export function EmptyReviewsGlyph({ size = 120, className }: GlyphProps) {
  return (
    <svg {...base("0 0 120 96", 2, size, className)}>
      <path d="M10 83 C32 81.5 70 84 110 82.5" />
      <path d="M22 83 C21.5 62 22.5 38 22 18 C34 16.5 48 17.5 61 17.5 C60.5 38 61.5 62 61 83" />
      <path d="M29 83 C28.5 64 29.5 42 29 25 C38 24 46 24.5 54 24.5 C53.5 44 54.5 64 54 83" />
      <path d="M29 25 C25 31 24.5 40 25 48 C25.5 62 25 74 24.5 83" />
      <path d="M46.5 55 C46.8 55.6 46.2 56.4 46.9 56.8" />
      <path d="M38 83 C37 79.5 39 77 42 76.8 C45 77 46.5 79.5 45.5 83" />
      <path d="M76 18 C76.5 22 76 26 76.4 30" />
      <path
        d="M71.5 30.5 C74.5 29.8 78 30 81 30.6 C81.6 35 81 40 80.4 44 C77.5 44.8 74.5 44.6 72 44 C71.2 40 71 35 71.5 30.5 Z"
        style={{
          fill: "var(--icon-accent-soft, none)",
          stroke: "var(--icon-accent, currentColor)",
        }}
      />
      <path
        d="M76 34.5 C74.6 36.5 74.8 38.8 76.2 40 C77.6 38.8 77.6 36.5 76 34.5"
        style={{ stroke: "var(--icon-accent, currentColor)" }}
      />
      <path d="M71.5 30.5 C72.5 28 79.5 28 81 30.6" />
      <path d="M94 83 C93 77 92.5 74 94.2 71.5 C97 71 100.5 71.2 102.5 71.8 C102.2 75 102.8 79 102 83" />
      <path d="M98 71 C97.6 66 98.4 62 98 57.5" />
      <path d="M98 63 C94 63 91.5 60.5 91.6 57 C95 57 97.5 59.5 98 63" />
      <path d="M98.2 60 C98.5 56 101 53.5 104.5 53.8 C104.5 57.5 102 60 98.2 60" />
      <path d="M66 90 C80 91.2 96 90.6 108 91.4" strokeDasharray="1 7" />
    </svg>
  );
}

export function EmptyRolloutGlyph({ size = 120, className }: GlyphProps) {
  return (
    <svg {...base("0 0 120 96", 2, size, className)}>
      <path d="M46 62 C45.5 50 46.5 36 46 24 C46 21.5 48 20.5 51 20.6 C54 20.5 56 21.6 56 24 C55.6 36 56.5 50 56 62" />
      <path d="M46.5 27.5 C49 28.6 53.5 28.4 55.6 27.4" />
      <path d="M55.5 23.5 C66 22 74 30 78 41 C81 49 86 53 94 54.5" />
      <path d="M94 54.5 C97.5 55 99 53.5 98.2 51.6" />
      <path d="M22 76 C32 74.6 40 77.2 50 76 C60 74.8 66 77 74 76.2" />
      <path d="M84 77 C90 76.2 96 77.4 102 76.4" />
      <path d="M34 86 C44 85 52 87 62 85.8 C70 85 76 86.6 84 85.8" />
      <path
        d="M14 63 C26 61.6 36 64 46 62.6 C56 61.4 70 64 80 62.8 C90 61.6 100 63.4 108 62.4"
        style={{ stroke: "var(--icon-accent, currentColor)" }}
      />
      <path
        d="M60 69.5 C66 68.4 74 69 78 70.2"
        style={{ stroke: "var(--icon-accent, currentColor)" }}
      />
    </svg>
  );
}

function base(
  viewBox: string,
  strokeWidth: number,
  size: number,
  className?: string,
): SVGProps<SVGSVGElement> {
  const [, , w, h] = viewBox.split(" ").map(Number);
  return {
    xmlns: "http://www.w3.org/2000/svg",
    viewBox,
    width: size,
    height: (size * (h ?? 1)) / (w ?? 1),
    fill: "none",
    stroke: "currentColor",
    strokeWidth,
    strokeLinecap: "round",
    strokeLinejoin: "round",
    className: className ? `${styles.glyph} ${className}` : styles.glyph,
    "aria-hidden": true,
    focusable: false,
  };
}

/** Wide decorative art for the page banner: a phone, a play mark, stars and a chat bubble. */
export function BannerArt({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 320 140"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M212 22C226 20 244 21 256 23C258 52 257 92 256 122C242 124 226 123 212 121C210 92 211 52 212 22Z" />
      <path d="M226 32C234 31 240 31.5 246 32" />
      <path d="M229 107C234 108 238 107.5 243 107" />
      <path d="M226 58L246 72L226 86Z" fill="currentColor" fillOpacity="0.25" />
      <path
        d="M120 40L127 56L145 58L132 70L136 88L120 79L104 88L108 70L95 58L113 56Z"
        fill="currentColor"
        fillOpacity="0.2"
      />
      <path d="M52 92C52 78 66 72 82 73C98 74 108 82 107 95C106 108 92 112 78 111L66 120L67 108C58 106 52 100 52 92Z" />
      <path d="M68 90H92M68 99H84" />
      <path d="M170 34C176 28 184 30 186 37M290 40L296 46M296 40L290 46M276 104C282 99 290 101 292 108" />
      <circle cx="180" cy="108" r="5" />
      <circle cx="30" cy="40" r="4" />
    </svg>
  );
}
