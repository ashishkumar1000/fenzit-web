import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import styles from "./AudienceDemoParts.module.css";

// Shared pieces of the Audience demo. The text inside the mock screens is deliberately
// not marked up as headings, so it stays out of the page outline.

export type DemoToast = { title: string; sub: string; Icon: LucideIcon };
export type Act = (change: () => void, toast: DemoToast, source: HTMLElement) => void;

type Tone = "blue" | "green" | "amber";

export function ScreenTop({ title, sub }: { title: string; sub: string }) {
  return (
    <div className={styles.top}>
      <div>
        <p className={styles.title}>{title}</p>
        <p className={styles.sub}>{sub}</p>
      </div>
      <span className={styles.live}>Live</span>
    </div>
  );
}

export function Stats({ items }: { items: [LucideIcon, Tone, ReactNode, string][] }) {
  return (
    <div className={styles.stats}>
      {items.map(([Icon, tone, value, label]) => (
        <div key={label} className={styles.stat}>
          <span className={`${styles.tile} ${styles[tone]}`}>
            <Icon aria-hidden="true" />
          </span>
          <p>
            <strong className={styles.value}>{value}</strong>
            <span className={styles.sub}>{label}</span>
          </p>
        </div>
      ))}
    </div>
  );
}

export function Card({
  title,
  fill,
  children,
}: {
  title?: string;
  fill?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={fill ? `${styles.card} ${styles.fill}` : styles.card}>
      {title ? <p className={styles.cardTitle}>{title}</p> : null}
      {children}
    </div>
  );
}

export function Pill({ tone = "blue", children }: { tone?: Tone; children: ReactNode }) {
  return <span className={`${styles.pill} ${styles[tone]}`}>{children}</span>;
}

export function Avatar({ initials, tone = "blue" }: { initials: string; tone?: Tone }) {
  return (
    <span className={`${styles.avatar} ${styles[`${tone}Solid`]}`} aria-hidden="true">
      {initials}
    </span>
  );
}

export function PhoneHero({
  title,
  sub,
  children,
}: {
  title: string;
  sub: string;
  children?: ReactNode;
}) {
  return (
    <div className={styles.hero}>
      <p className={styles.heroTitle}>{title}</p>
      <p className={styles.heroSub}>{sub}</p>
      {children}
    </div>
  );
}

export const demo = styles;
