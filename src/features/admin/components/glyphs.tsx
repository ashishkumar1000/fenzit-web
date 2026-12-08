import {
  Building2,
  CalendarDays,
  ChevronRight,
  CircleCheck,
  ClipboardCheck,
  Clock,
  CloudUpload,
  Contact,
  Download,
  IdCard,
  IndianRupee,
  KeyRound,
  Paperclip,
  ScanSearch,
  Shield,
  SlidersHorizontal,
  UserRound,
  UserRoundX,
} from "lucide-react";
import styles from "./glyphs.module.css";

/**
 * Console marks. Every icon in the console is Lucide — the same family the
 * rail's Settings, Reports, Leave and Help use — so the whole surface speaks
 * one stroke language at one weight. Nothing here draws an icon by hand: raw
 * SVG is reserved for the one genuinely illustrative graphic, ConsoleArt,
 * which is authored on a 440×240 canvas and is not an icon.
 *
 * Lucide marks inherit currentColor and take `size` and `strokeWidth={1.75}`
 * so call sites keep controlling footprint without touching internals.
 */

type GlyphProps = { size?: number };

/** Lucide magnifier over a record — the Inspect section. */
export function GlyphInspect({ size = 20 }: GlyphProps) {
  return <ScanSearch size={size} strokeWidth={1.75} aria-hidden="true" />;
}

/** Lucide contact card — the Account section. */
export function GlyphAccount({ size = 20 }: GlyphProps) {
  return <Contact size={size} strokeWidth={1.75} aria-hidden="true" />;
}

/** Lucide office tower — the Company section. */
export function GlyphCompany({ size = 20 }: GlyphProps) {
  return <Building2 size={size} strokeWidth={1.75} aria-hidden="true" />;
}

/** Lucide person — the Me section. */
export function GlyphMe({ size = 20 }: GlyphProps) {
  return <UserRound size={size} strokeWidth={1.75} aria-hidden="true" />;
}

/** Lucide identity card — the Customers section. */
export function GlyphCustomers({ size = 20 }: GlyphProps) {
  return <IdCard size={size} strokeWidth={1.75} aria-hidden="true" />;
}

/** Lucide checklist — the Jobs section. */
export function GlyphJobs({ size = 20 }: GlyphProps) {
  return <ClipboardCheck size={size} strokeWidth={1.75} aria-hidden="true" />;
}

/** Lucide calendar — the Holidays section. */
export function GlyphHolidays({ size = 20 }: GlyphProps) {
  return <CalendarDays size={size} strokeWidth={1.75} aria-hidden="true" />;
}

/** Lucide rupee — the Salary section. */
export function GlyphPayroll({ size = 20 }: GlyphProps) {
  return <IndianRupee size={size} strokeWidth={1.75} aria-hidden="true" />;
}

/** Lucide clock — the Attendance section. */
export function GlyphAttendance({ size = 20 }: GlyphProps) {
  return <Clock size={size} strokeWidth={1.75} aria-hidden="true" />;
}

/** Lucide shield — staff-only markers. */
export function GlyphShield({ size = 16 }: GlyphProps) {
  return <Shield size={size} strokeWidth={1.75} aria-hidden="true" />;
}

/** Lucide key — flag controls. */
export function GlyphKey({ size = 16 }: GlyphProps) {
  return <KeyRound size={size} strokeWidth={1.75} aria-hidden="true" />;
}

/** Lucide chevron — the landing index's in-app "go" affordance. */
export function GlyphArrow({ size = 18 }: GlyphProps) {
  return <ChevronRight size={size} strokeWidth={1.75} aria-hidden="true" />;
}

/** Lucide download — the sheet download action. */
export function GlyphDownload({ size = 18 }: GlyphProps) {
  return <Download size={size} strokeWidth={1.75} aria-hidden="true" />;
}

/** Lucide circled check — the safe-preview promise. */
export function GlyphCheckCircle({ size = 16 }: GlyphProps) {
  return <CircleCheck size={size} strokeWidth={1.75} aria-hidden="true" />;
}

/** Lucide cloud upload — the dropzone's invite. */
export function GlyphCloudUpload({ size = 24 }: GlyphProps) {
  return <CloudUpload size={size} strokeWidth={1.75} aria-hidden="true" />;
}

/** Lucide paperclip — the file-picker affordance. */
export function GlyphPaperclip({ size = 16 }: GlyphProps) {
  return <Paperclip size={size} strokeWidth={1.75} aria-hidden="true" />;
}

/**
 * The console's hero scene: a dossier card mid-inspection — badge, redacted
 * rows, a magnifier that catches the light, sparkles. Authored artwork, not an
 * icon: it is a 440×240 illustration with tinted fills, so it stays hand-drawn
 * in the same sketchy spirit as the sign-up art.
 */
export function ConsoleArt() {
  return (
    <svg
      className={`${styles.art} ${styles.line}`}
      viewBox="0 0 440 240"
      aria-hidden="true"
      focusable="false"
    >
      {/* back card, fanned */}
      <rect className={styles.soft} x="86" y="46" width="210" height="140" rx="14" />
      {/* front dossier card */}
      <rect className={styles.card} x="66" y="62" width="210" height="140" rx="14" />
      {/* face chip + name bars */}
      <circle className={styles.inkThin} cx="104" cy="102" r="16" />
      <path className={styles.inkThin} d="M94 112c2-8 18-8 20 0" />
      <path className={styles.inkBold} d="M132 94h74M132 108h52" />
      {/* redacted rows */}
      <path className={styles.thin} d="M88 138h126M88 154h104M88 170h118" />
      {/* staff badge, top right of the card */}
      <circle className={styles.accent} cx="252" cy="86" r="14" />
      <path className={styles.accent} d="M246 86l4 4 8-8" />
      <path className={styles.accent} d="M252 100v12l-6-4M252 112l6-4" />
      {/* magnifier over the corner */}
      <circle className={styles.accent} cx="296" cy="168" r="26" />
      <path className={styles.accent} d="M315 187l26 26" />
      <path className={styles.thin} d="M284 160a16 16 0 0 1 14-8" />
      {/* sparkles */}
      <path className={styles.accent} d="M330 60v14M323 67h14" />
      <path className={styles.thin} d="M52 44v10M47 49h10" />
      <path className={styles.thin} d="M368 128v10M363 133h10" />
      <circle className={styles.accent} cx="60" cy="180" r="3" />
      <circle className={styles.accent} cx="386" cy="86" r="2.5" />
    </svg>
  );
}

/** Lucide person with a minus — the Deletion requests section. */
export function GlyphDeletion({ size = 20 }: GlyphProps) {
  return <UserRoundX size={size} strokeWidth={1.75} aria-hidden="true" />;
}

/** Lucide sliders — the Config section. */
export function GlyphConfig({ size = 20 }: GlyphProps) {
  return <SlidersHorizontal size={size} strokeWidth={1.75} aria-hidden="true" />;
}
