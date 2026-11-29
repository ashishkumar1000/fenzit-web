import styles from "./SummaryBand.module.css";

export type SummaryItem = { label: string; value: string | number };

/** Hairline-separated counters, not four cards (DESIGN). */
export function SummaryBand({ items }: { items: SummaryItem[] }) {
  return (
    <dl className={styles.band}>
      {items.map((item) => (
        <div key={item.label} className={styles.item}>
          <dt className={styles.label}>{item.label}</dt>
          <dd className={styles.value}>{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}
