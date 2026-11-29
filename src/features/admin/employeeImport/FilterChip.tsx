import styles from "./FilterChip.module.css";

type Props = {
  label: string;
  /** Omitted when the chip does not count anything yet. */
  count?: number | null;
  pressed: boolean;
  onClick: () => void;
};

/** A pill that filters a list and carries its own count (DESIGN: chips with counts). */
export function FilterChip({ label, count, pressed, onClick }: Props) {
  return (
    <button type="button" className={styles.chip} aria-pressed={pressed} onClick={onClick}>
      <span className={styles.label}>{label}</span>
      {count !== undefined && count !== null ? <span className={styles.count}>{count}</span> : null}
    </button>
  );
}
