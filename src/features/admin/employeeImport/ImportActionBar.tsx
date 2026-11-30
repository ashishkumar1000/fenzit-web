import { TriangleAlert } from "lucide-react";
import { StickyActionBar } from "./StickyActionBar";
import styles from "./ImportActionBar.module.css";

type Props = {
  importCount: number;
  skippedCount: number;
  checking: boolean;
  downloadBusy: boolean;
  canDownloadErrors: boolean;
  disabled: boolean;
  onDownload: () => void;
  onImport: () => void;
};

/**
 * The consequence before the verb: how many rows will be created and how many
 * will be skipped. The primary label always names the count the server will
 * actually add, so the button never promises more than the import delivers.
 */
export function ImportActionBar({
  importCount,
  skippedCount,
  checking,
  downloadBusy,
  canDownloadErrors,
  disabled,
  onDownload,
  onImport,
}: Props) {
  const rows = importCount === 1 ? "employee" : "employees";
  return (
    <StickyActionBar
      note={
        <p className={styles.sentence}>
          {!checking && skippedCount > 0 ? (
            <TriangleAlert size={16} className={styles.warnIcon} aria-hidden="true" />
          ) : null}
          <span id="import-disabled-reason">
            {checking
              ? "Checking all employee details…"
              : importCount === 0
                ? "No employees are ready to be added. Please fix the errors in at least one row."
                : `${importCount} ${rows} will be added to your company.`}
            {!checking && skippedCount > 0
              ? ` ${skippedCount} ${skippedCount === 1 ? "row" : "rows"} with errors will be skipped.`
              : ""}
          </span>
        </p>
      }
    >
      <button
        type="button"
        className={styles.secondary}
        onClick={onDownload}
        disabled={!canDownloadErrors || downloadBusy}
      >
        {downloadBusy ? "Preparing…" : "Download Excel file with errors"}
      </button>
      <button
        type="button"
        className={styles.primary}
        onClick={onImport}
        disabled={disabled}
        aria-describedby={importCount === 0 ? "import-disabled-reason" : undefined}
      >
        {importCount === 0
          ? "Add employees"
          : `Add ${importCount} ${importCount === 1 ? "employee" : "employees"}`}
      </button>
    </StickyActionBar>
  );
}
