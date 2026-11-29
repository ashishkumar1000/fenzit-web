import { Button } from "../../../../components/ui/Button";
import styles from "./SaveBar.module.css";

/**
 * Sticky bar at the bottom of the form. Slides up while there are unsaved
 * changes; quiet "All changes saved" line otherwise.
 */
export function SaveBar({
  dirty,
  saving,
  errorCount,
  onDiscard,
}: {
  dirty: boolean;
  saving: boolean;
  errorCount: number;
  onDiscard: () => void;
}) {
  const status = saving
    ? "Saving your changes…"
    : errorCount > 0
      ? `${errorCount} ${errorCount === 1 ? "field needs" : "fields need"} a fix before saving`
      : dirty
        ? "You have unsaved changes"
        : "All changes saved";
  return (
    <div className={dirty || saving ? styles.barActive : styles.bar}>
      <p id="config-save-status" className={styles.status} role="status">
        <span
          className={errorCount > 0 ? styles.dotBad : dirty ? styles.dotDirty : styles.dotClean}
        />
        {status}
      </p>
      <div className={styles.actions}>
        <Button variant="secondary" onClick={onDiscard} disabled={!dirty || saving}>
          Discard
        </Button>
        <Button type="submit" disabled={!dirty || saving} describedBy="config-save-status">
          {saving ? "Saving…" : "Save changes"}
        </Button>
      </div>
    </div>
  );
}
