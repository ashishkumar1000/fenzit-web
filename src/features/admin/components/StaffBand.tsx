import type { ReactNode } from "react";
import { BackdropArt } from "./HeroArt";
import styles from "./StaffBand.module.css";

/** The blue band on the staff look-up pages: it owns the h1 and holds the
 *  search (`children`). Pass `art` only while there is nothing to read yet. */
export function StaffBand({
  title,
  subtitle,
  art,
  children,
}: {
  title: string;
  subtitle: string;
  art?: ReactNode;
  children: ReactNode;
}) {
  return (
    <header className={styles.stage}>
      <BackdropArt />
      <div className={styles.intro}>
        <p className={styles.eyebrow}>Fenzit staff</p>
        <h1 className={styles.title}>{title}</h1>
        <p className={styles.subtitle}>{subtitle}</p>
        {children}
      </div>
      {art ? <div className={styles.art}>{art}</div> : null}
    </header>
  );
}
