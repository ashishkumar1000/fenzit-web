import { useRef, useState } from "react";
import type { ImportRow, RowResult } from "./employeeImportApi";
import styles from "./ReviewTable.module.css";
import { REVIEW_COLUMNS, type ReviewColumn } from "./reviewColumns";

export type { ReviewColumn };

type Offices = { id: string; name: string }[];
type OnEdit = (rowNumber: number, key: keyof ImportRow, value: string) => void;

type Props = {
  rows: ImportRow[];
  results: Map<number, RowResult>;
  offices: Offices;
  roles: readonly string[];
  onEdit: OnEdit;
  onRemove: (rowNumber: number) => void;
};

/** Full name stays visible beside the sticky Row column (P8). */
function cellClass(key: keyof ImportRow): string | undefined {
  return key === "fullName" ? styles.stickyName : undefined;
}

/**
 * The review table (plan 8, P7). Each cell is a button whose accessible name
 * says the column, row and status. Its message is linked with aria-describedby
 * and shown on focus or tap, never hover-only. The edit draft lives in the row,
 * so typing re-renders one row, not the whole table. Cells stay enabled while
 * a check runs: edits are debounced and the latest check wins.
 */
export function ReviewTable({ rows, results, offices, roles, onEdit, onRemove }: Props) {
  return (
    <div className={styles.scroll}>
      <table className={styles.table}>
        <thead>
          <tr>
            <th scope="col" className={`${styles.sticky} ${styles.stickyRow}`}>
              Row
            </th>
            {REVIEW_COLUMNS.map((c) => (
              <th key={c.key} scope="col">
                {c.label}
              </th>
            ))}
            <th scope="col">Remove</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <ReviewRow
              key={row.rowNumber}
              row={row}
              result={results.get(row.rowNumber)}
              offices={offices}
              roles={roles}
              onEdit={onEdit}
              onRemove={onRemove}
            />
          ))}
        </tbody>
      </table>
    </div>
  );
}

type RowProps = {
  row: ImportRow;
  result: RowResult | undefined;
  offices: Offices;
  roles: readonly string[];
  onEdit: OnEdit;
  onRemove: (rowNumber: number) => void;
};

function ReviewRow({ row, result, offices, roles, onEdit, onRemove }: RowProps) {
  const [editingKey, setEditingKey] = useState<keyof ImportRow | null>(null);
  const [draft, setDraft] = useState("");
  const [active, setActive] = useState<string | null>(null);
  // Enter, Escape and blur can all fire for one edit; only the first counts.
  const settled = useRef(false);
  // The cell to focus again after Enter or Escape (a blur must not pull focus back).
  const refocus = useRef<keyof ImportRow | null>(null);
  const status = result?.status ?? "ready";

  function startEdit(key: keyof ImportRow, current: string) {
    settled.current = false;
    setEditingKey(key);
    setDraft(current);
  }

  function finish(key: keyof ImportRow, current: string, save: boolean, focusCell: boolean) {
    if (settled.current) return;
    settled.current = true;
    const next = draft.trim();
    if (save && next !== current) onEdit(row.rowNumber, key, next);
    if (focusCell) refocus.current = key;
    setEditingKey(null);
  }

  function editor(col: ReviewColumn, current: string) {
    const common = {
      "aria-label": `${col.label}, row ${row.rowNumber}`,
      value: draft,
      onBlur: () => finish(col.key, current, true, false),
      autoFocus: true,
      className: styles.input,
    };
    const onKeyDown = (e: React.KeyboardEvent) => {
      if (e.key === "Enter") finish(col.key, current, true, true);
      if (e.key === "Escape") finish(col.key, current, false, true);
    };
    if (col.key === "role") {
      return (
        <select {...common} onChange={(e) => setDraft(e.target.value)} onKeyDown={onKeyDown}>
          <option value="">Choose a role</option>
          {roles.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </select>
      );
    }
    if (col.key === "office") {
      return (
        <select {...common} onChange={(e) => setDraft(e.target.value)} onKeyDown={onKeyDown}>
          <option value="">No office</option>
          {offices.map((o) => (
            <option key={o.id} value={o.name}>
              {o.name}
            </option>
          ))}
        </select>
      );
    }
    return <input {...common} onChange={(e) => setDraft(e.target.value)} onKeyDown={onKeyDown} />;
  }

  return (
    <tr className={styles[status]}>
      <th scope="row" className={`${styles.sticky} ${styles.stickyRow}`}>
        {row.rowNumber}
      </th>
      {REVIEW_COLUMNS.map((col) => {
        const message = (result?.issues ?? [])
          .filter((i) => i.column === col.issueColumn)
          .map((i) => i.message)
          .join(" ");
        const cellId = `cell-${row.rowNumber}-${col.key}`;
        const raw = row[col.key];
        const value = typeof raw === "string" ? raw : "";
        const hasIssue = message !== "";
        if (editingKey === col.key) {
          return (
            <td key={col.key} className={cellClass(col.key)}>
              {editor(col, value)}
            </td>
          );
        }
        return (
          <td key={col.key} className={cellClass(col.key)}>
            <button
              type="button"
              ref={(el) => {
                if (el !== null && refocus.current === col.key) {
                  refocus.current = null;
                  el.focus();
                }
              }}
              className={`${styles.cell} ${hasIssue ? styles.cellIssue : ""}`}
              aria-label={`${col.label}, row ${row.rowNumber}${hasIssue ? `, ${status === "error" ? "error" : "warning"}` : ""}`}
              aria-describedby={hasIssue ? cellId : undefined}
              aria-expanded={active === cellId}
              onClick={() => {
                setActive(active === cellId ? null : cellId);
                startEdit(col.key, value);
              }}
              onFocus={() => setActive(cellId)}
            >
              {value === "" ? (
                <span className={styles.empty}>{col.required ? "Missing" : "—"}</span>
              ) : (
                value
              )}
            </button>
            {hasIssue ? (
              <span
                id={cellId}
                className={`${styles.message} ${status === "error" ? styles.errorText : styles.warningText}`}
              >
                {status === "error" ? "Error: " : "Warning: "}
                {message}
              </span>
            ) : null}
          </td>
        );
      })}
      <td>
        <button
          type="button"
          className={styles.remove}
          onClick={() => onRemove(row.rowNumber)}
          aria-label={`Remove row ${row.rowNumber}`}
        >
          Remove
        </button>
      </td>
    </tr>
  );
}
