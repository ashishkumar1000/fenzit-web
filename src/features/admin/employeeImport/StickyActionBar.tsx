import type { ReactNode } from "react";
import styles from "./StickyActionBar.module.css";

type Props = {
  /** The consequence, stated before the verb. */
  note?: ReactNode;
  children: ReactNode;
};

/** The bar that keeps the import action and its consequence on screen. */
export function StickyActionBar({ note, children }: Props) {
  return (
    <div className={styles.bar}>
      <div className={styles.inner}>
        {note !== undefined ? <div className={styles.note}>{note}</div> : null}
        <div className={styles.actions}>{children}</div>
      </div>
    </div>
  );
}
