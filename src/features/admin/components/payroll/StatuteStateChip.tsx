import styles from "./StatuteStateChip.module.css";

/**
 * The one status tag on a statutory card: "Deducting" while the company
 * takes the statute, "Not deducting" while it does not. Decoration in words —
 * the switch beside it is the control, and the tag never replaces the
 * screen-reader state of that switch.
 */
export function StatuteStateChip({ enabled }: { enabled: boolean }) {
  return (
    <span className={styles.chip} data-enabled={enabled}>
      {enabled ? "Deducting" : "Not deducting"}
    </span>
  );
}
