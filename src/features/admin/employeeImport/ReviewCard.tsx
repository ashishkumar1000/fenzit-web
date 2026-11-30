import { REVIEW_COLUMNS, type ReviewColumn } from "./reviewColumns";
import { columnLabel, rowLevel } from "./reviewRowStatus";
import { CellEditor } from "./CellEditor";
import { SeverityMark } from "./SeverityMark";
import type { ReviewRowProps } from "./reviewTableTypes";
import type { RowIssue } from "./employeeImportApi";
import styles from "./ReviewCard.module.css";

function columnFor(issue: RowIssue): ReviewColumn | undefined {
  return REVIEW_COLUMNS.find((c) => c.issueColumn === issue.column);
}

/** One employee on a phone: severity, name, row, one metadata line, one problem. */
export function ReviewCard({ row, result, offices, roles, handlers }: ReviewRowProps) {
  const level = rowLevel(result);
  const issues = result?.issues ?? [];
  const editingKey = handlers.editing?.rowNumber === row.rowNumber ? handlers.editing.key : null;
  const open = handlers.openRow === row.rowNumber;
  const first = issues[0];
  // A hidden-column issue has no cell to fix; the first editable issue is the
  // one the Fix button can act on.
  const fixColumn = issues.map(columnFor).find((c) => c !== undefined);
  const meta = [
    {
      label: "Mobile number",
      value:
        row.mobile === undefined || row.mobile === "" ? "Mobile number not entered" : row.mobile,
    },
    ...(row.role === undefined || row.role === ""
      ? []
      : [{ label: "Access type", value: row.role }]),
    ...(row.office === undefined || row.office === ""
      ? []
      : [{ label: "Office", value: row.office }]),
  ];

  return (
    <li className={styles.card} data-level={level}>
      <div className={styles.top}>
        <SeverityMark level={level} />
        <div className={styles.who}>
          <span className={styles.name}>
            {row.fullName === undefined || row.fullName === "" ? "Name not entered" : row.fullName}
          </span>
          <span className={styles.rowNo}>Row {row.rowNumber}</span>
        </div>
      </div>
      <p className={styles.meta}>
        {meta.map((part) => (
          <span key={part.label}>
            <span className={styles.sr}>{part.label}: </span>
            {part.value}
          </span>
        ))}
      </p>

      {editingKey !== null && fixColumn !== undefined ? (
        <div className={styles.fixer}>
          <CellEditor
            column={fixColumn}
            rowNumber={row.rowNumber}
            draft={handlers.draft}
            offices={offices}
            roles={roles}
            onDraft={handlers.onDraft}
            onSave={() => {
              const raw = row[fixColumn.key];
              handlers.onFinish(
                { rowNumber: row.rowNumber, key: fixColumn.key },
                typeof raw === "string" ? raw : "",
                true,
                true,
              );
            }}
            onCancel={() => {
              const raw = row[fixColumn.key];
              handlers.onFinish(
                { rowNumber: row.rowNumber, key: fixColumn.key },
                typeof raw === "string" ? raw : "",
                false,
                true,
              );
            }}
            saveOnBlur={false}
          />
          <div className={styles.fixerActions}>
            <button
              type="button"
              className={styles.secondary}
              onClick={() => {
                const raw = row[fixColumn.key];
                handlers.onFinish(
                  { rowNumber: row.rowNumber, key: fixColumn.key },
                  typeof raw === "string" ? raw : "",
                  false,
                  true,
                );
              }}
            >
              Cancel
            </button>
            <button
              type="button"
              className={styles.primary}
              onClick={() => {
                const raw = row[fixColumn.key];
                handlers.onFinish(
                  { rowNumber: row.rowNumber, key: fixColumn.key },
                  typeof raw === "string" ? raw : "",
                  true,
                  true,
                );
              }}
            >
              Save
            </button>
          </div>
        </div>
      ) : first !== undefined ? (
        <div className={styles.problem}>
          <SeverityMark level={first.level} />
          <p className={styles.problemText}>
            <strong>{columnLabel(first.column)}:</strong> {first.message}
          </p>
          {fixColumn !== undefined ? (
            <button
              type="button"
              className={styles.fix}
              ref={(el) => {
                if (el !== null && handlers.consumeRefocus(row.rowNumber, fixColumn.key)) {
                  el.focus();
                }
              }}
              onClick={() => {
                const raw = row[fixColumn.key];
                handlers.onStartEdit(
                  { rowNumber: row.rowNumber, key: fixColumn.key },
                  typeof raw === "string" ? raw : "",
                );
              }}
            >
              Fix
            </button>
          ) : null}
        </div>
      ) : null}

      {open && issues.length > 0 ? (
        <ul className={styles.allIssues}>
          {issues.map((issue) => (
            <li key={`${issue.column}-${issue.message}`} className={styles.issue}>
              <SeverityMark level={issue.level} />
              <span>
                <strong>{columnLabel(issue.column)}:</strong> {issue.message}
              </span>
            </li>
          ))}
        </ul>
      ) : null}

      {editingKey === null ? (
        <div className={styles.actions}>
          {issues.length > 1 ? (
            <button
              type="button"
              className={styles.link}
              aria-expanded={open}
              onClick={() => handlers.onToggleRow(row.rowNumber)}
            >
              {open ? "Hide problems" : `View all ${issues.length} problems`}
            </button>
          ) : (
            <span />
          )}
          <button
            type="button"
            className={styles.remove}
            onClick={() => handlers.onRemove(row.rowNumber)}
          >
            Remove employee
          </button>
        </div>
      ) : null}
    </li>
  );
}
