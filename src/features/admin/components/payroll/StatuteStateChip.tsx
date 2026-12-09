import styles from "./StatuteStateChip.module.css";

/**
 * The one status tag on a statutory card: "Enabled" while the company
 * deducts the statute, "Disabled" while it does not. Decoration in words —
 * the switch beside it is the control, and the tag never replaces the
 * screen-reader state of that switch.
 */
export function StatuteStateChip({ enabled }: { enabled: boolean }) {
  return (
    <span className={styles.chip} data-enabled={enabled}>
      {enabled ? "Enabled" : "Disabled"}
    </span>
  );
}
