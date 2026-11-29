import type { RowResult } from "./employeeImportApi";
import { columnLabel, issuesForColumn } from "./reviewRowStatus";
import { SeverityMark } from "./SeverityMark";
import { REVIEW_COLUMNS } from "./reviewColumns";
import styles from "./ReviewRowMessage.module.css";

type Props = {
  result: RowResult | undefined;
  /** The cell the user is working on, or null to list the whole row. */
  focusColumn: string | null;
  onDone: () => void;
};

/**
 * The one visible message surface of the review: the focused cell's issue, or
 * every issue on the row when the status cell was opened. Errors on columns the
 * table does not show (employee code, bank, PAN) are visible here too.
 */
export function ReviewRowMessage({ result, focusColumn, onDone }: Props) {
  const cellIssues = focusColumn === null ? [] : issuesForColumn(result, focusColumn);
  const issues = cellIssues.length > 0 ? cellIssues : (result?.issues ?? []);
  if (issues.length === 0) return null;
  const level = issues.some((issue) => issue.level === "error") ? "error" : "warning";

  return (
    <tr className={styles.row}>
      <td colSpan={REVIEW_COLUMNS.length + 4} className={styles.cell} data-level={level}>
        <div className={styles.strip}>
          <ul className={styles.issues}>
            {issues.map((issue) => (
              <li key={`${issue.column}-${issue.message}`} className={styles.issue}>
                <SeverityMark level={issue.level} />
                <span>
                  <strong className={styles.column}>{columnLabel(issue.column)}:</strong>{" "}
                  {issue.message}
                </span>
              </li>
            ))}
          </ul>
          <button type="button" className={styles.done} onClick={onDone}>
            Done
          </button>
        </div>
      </td>
    </tr>
  );
}
