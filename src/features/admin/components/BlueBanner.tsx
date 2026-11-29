import type { ReactNode } from "react";
import { Link } from "react-router";
import styles from "./BlueBanner.module.css";

/**
 * The staff console's blue page frame: Jira-style tokens for everything inside,
 * and a gradient banner that owns the page's h1 (the shell's greeting steps
 * aside). `art` is decorative line art drawn at the banner's right edge.
 */
export function BlueBanner({
  eyebrow = "Fenzit staff",
  breadcrumb = false,
  title,
  subtitle,
  art,
  children,
}: {
  eyebrow?: string;
  /** Show "Console › title" as a breadcrumb in place of the eyebrow. */
  breadcrumb?: boolean;
  title: string;
  subtitle: string;
  art: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className={styles.frame}>
      <header className={styles.banner}>
        <span className={styles.art} aria-hidden="true">
          {art}
        </span>
        {breadcrumb ? (
          <nav className={styles.crumbs} aria-label="Breadcrumb">
            <Link to="/admin" className={styles.crumbRoot}>
              Console
            </Link>
            <span aria-hidden="true">›</span>
            <span aria-current="page">{title}</span>
          </nav>
        ) : (
          <p className={styles.eyebrow}>{eyebrow}</p>
        )}
        <h1 className={styles.title}>{title}</h1>
        <p className={styles.subtitle}>{subtitle}</p>
      </header>
      {children}
    </div>
  );
}
