import { Fragment } from "react";
import { X } from "lucide-react";
import type { ImportRow } from "./employeeImportApi";
import { REVIEW_COLUMNS } from "./reviewColumns";
import { columnLabel, issuesForColumn, rowLevel, rowStatusWord } from "./reviewRowStatus";
import { CellEditor } from "./CellEditor";
import { ReviewRowMessage } from "./ReviewRowMessage";
import { SeverityMark } from "./SeverityMark";
import type { ReviewRowProps } from "./reviewTableTypes";
import { COLUMN_CLASS } from "./reviewTableClasses";
import styles from "./ReviewRow.module.css";

/** One row of the review table: severity, values that rest, one open strip. */
export function ReviewRow({ row, result, offices, roles, handlers }: ReviewRowProps) {
  const level = rowLevel(result);
  const status = rowStatusWord(result);
  const { editing, draft, openRow } = handlers;
  const editingKey = editing?.rowNumber === row.rowNumber ? editing.key : null;
  const open = openRow === row.rowNumber;

  return (
    <Fragment>
      <tr className={styles.row} data-level={level}>
        <td className={styles.colMark}>
          <SeverityMark level={status.level} />
        </td>
        <th scope="row" className={styles.colRow}>
          {row.rowNumber}
        </th>
        {REVIEW_COLUMNS.map((col) => {
          const cellIssues = issuesForColumn(result, col.issueColumn);
          const hasIssue = cellIssues.length > 0;
          const cellLevel = cellIssues.some((i) => i.level === "error") ? "error" : "warning";
          const raw = row[col.key];
          const value = typeof raw === "string" ? raw : "";
          const cellId = `cell-${row.rowNumber}-${col.key}`;
          if (editingKey === col.key) {
            return (
              <td key={col.key} className={COLUMN_CLASS[col.key]}>
                <CellEditor
                  column={col}
                  rowNumber={row.rowNumber}
                  draft={draft}
                  offices={offices}
                  roles={roles}
                  onDraft={handlers.onDraft}
                  onSave={(via) =>
                    handlers.onFinish(
                      { rowNumber: row.rowNumber, key: col.key },
                      value,
                      true,
                      via === "enter",
                    )
                  }
                  onCancel={() =>
                    handlers.onFinish(
                      { rowNumber: row.rowNumber, key: col.key },
                      value,
                      false,
                      true,
                    )
                  }
                  saveOnBlur
                />
              </td>
            );
          }
          return (
            <td key={col.key} className={COLUMN_CLASS[col.key]}>
              <button
                type="button"
                ref={(el) => {
                  if (el !== null && handlers.consumeRefocus(row.rowNumber, col.key)) el.focus();
                }}
                className={styles.cell}
                aria-label={`${col.label}, row ${row.rowNumber}${hasIssue ? (cellLevel === "error" ? ", has an error" : ", needs checking") : ""}`}
                aria-describedby={hasIssue ? cellId : undefined}
                title={value}
                onClick={() =>
                  handlers.onStartEdit({ rowNumber: row.rowNumber, key: col.key }, value)
                }
              >
                <span className={styles.value}>
                  {value === "" ? (
                    <span className={styles.empty}>
                      {col.required ? "Required" : "Not provided"}
                    </span>
                  ) : (
                    value
                  )}
                </span>
                {hasIssue ? (
                  <span className={styles.dot} data-level={cellLevel} aria-hidden="true" />
                ) : null}
              </button>
              {hasIssue ? (
                <span id={cellId} className={styles.sr}>
                  {cellIssues.map((i) => `${columnLabel(i.column)}: ${i.message}`).join(" ")}
                </span>
              ) : null}
            </td>
          );
        })}
        <td className={styles.colStatus}>
          <button
            type="button"
            ref={(el) => {
              if (el !== null && handlers.consumeStatusRefocus(row.rowNumber)) el.focus();
            }}
            className={styles.status}
            data-level={status.level}
            aria-expanded={open}
            aria-label={`${status.word}, row ${row.rowNumber}`}
            title={status.word}
            onClick={() => handlers.onToggleRow(row.rowNumber)}
          >
            <span className={styles.statusWord}>{status.short}</span>
          </button>
        </td>
        <td className={styles.colRemove}>
          <button
            type="button"
            className={styles.remove}
            onClick={() => handlers.onRemove(row.rowNumber)}
            aria-label={`Remove employee in row ${row.rowNumber}`}
            title={`Remove employee in row ${row.rowNumber}`}
          >
            <X size={16} aria-hidden="true" />
          </button>
        </td>
      </tr>
      {open ? (
        <ReviewRowMessage
          result={result}
          focusColumn={editingKey === null ? null : issueColumnOf(editingKey)}
          onDone={() => handlers.onCloseRow(row.rowNumber)}
        />
      ) : null}
    </Fragment>
  );
}

function issueColumnOf(key: keyof ImportRow): string {
  return REVIEW_COLUMNS.find((c) => c.key === key)?.issueColumn ?? "";
}
