import type { ReactNode } from "react";
import styles from "./SettingsCard.module.css";

/** An editable settings card: glyph tile, title, helper, optional right slot, body, audit line. */
export function SettingsCard({
  id,
  title,
  subtitle,
  glyph,
  aside,
  audit,
  index = 0,
  children,
}: {
  id: string;
  title: string;
  subtitle: string;
  glyph: ReactNode;
  aside?: ReactNode;
  audit?: ReactNode;
  index?: number;
  children: ReactNode;
}) {
  return (
    <section className={styles.card} aria-labelledby={id} style={{ ["--i" as string]: index }}>
      <header className={styles.head}>
        <span className={styles.tile}>{glyph}</span>
        <div className={styles.headText}>
          <h3 id={id} className={styles.title}>
            {title}
          </h3>
          <p className={styles.subtitle}>{subtitle}</p>
        </div>
        {aside ? <div className={styles.aside}>{aside}</div> : null}
      </header>
      <div className={styles.body}>{children}</div>
      {audit ? <footer className={styles.audit}>{audit}</footer> : null}
    </section>
  );
}
