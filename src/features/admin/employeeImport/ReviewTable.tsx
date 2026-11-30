import { useRef, useState } from "react";
import type { ImportRow, RowResult } from "./employeeImportApi";
import { REVIEW_COLUMNS } from "./reviewColumns";
import {
  COLUMN_CLASS,
  MARK_CLASS,
  REMOVE_CLASS,
  ROW_CLASS,
  STATUS_CLASS,
} from "./reviewTableClasses";
import { ReviewRow } from "./ReviewRow";
import { ReviewCard } from "./ReviewCard";
import { useIsPhone } from "./useIsPhone";
import type { Cell, Office } from "./reviewTableTypes";
import styles from "./ReviewTable.module.css";

type Props = {
  rows: ImportRow[];
  results: Map<number, RowResult>;
  offices: Office[];
  roles: readonly string[];
  onEdit: (rowNumber: number, key: keyof ImportRow, value: string) => void;
  onRemove: (rowNumber: number) => void;
};

/**
 * The review table (DESIGN §2). One open cell at a time, held here rather than
 * in each row so it can be enforced. Enter saves and returns focus without
 * re-opening the editor; Escape cancels. On a phone the same state drives the
 * stacked cards, so the two layouts cannot disagree.
 */
export function ReviewTable({ rows, results, offices, roles, onEdit, onRemove }: Props) {
  const isPhone = useIsPhone();
  const [editing, setEditing] = useState<Cell | null>(null);
  const [draft, setDraft] = useState("");
  const [openRow, setOpenRow] = useState<number | null>(null);
  // Enter, Escape and blur can all fire for one edit; only the first counts.
  const settled = useRef(false);
  const refocus = useRef<Cell | null>(null);
  const statusRefocus = useRef<number | null>(null);

  function startEdit(cell: Cell, current: string) {
    settled.current = false;
    setEditing(cell);
    setDraft(current);
    setOpenRow(cell.rowNumber);
  }

  function finish(cell: Cell, current: string, save: boolean, focusCell: boolean) {
    if (settled.current) return;
    settled.current = true;
    if (save) {
      const next = draft.trim();
      if (next !== current) onEdit(cell.rowNumber, cell.key, next);
    }
    // A blur save must not pull focus back: the user clicked somewhere else.
    if (focusCell) refocus.current = cell;
    setEditing(null);
  }

  function toggleRow(rowNumber: number) {
    settled.current = true;
    setEditing(null);
    setOpenRow(openRow === rowNumber ? null : rowNumber);
  }

  function closeRow(rowNumber: number) {
    statusRefocus.current = rowNumber;
    setOpenRow(null);
    setEditing(null);
  }

  function consumeStatusRefocus(rowNumber: number): boolean {
    if (statusRefocus.current === rowNumber) {
      statusRefocus.current = null;
      return true;
    }
    return false;
  }

  function consumeRefocus(rowNumber: number, key: keyof ImportRow): boolean {
    const target = refocus.current;
    if (target !== null && target.rowNumber === rowNumber && target.key === key) {
      refocus.current = null;
      return true;
    }
    return false;
  }

  const handlers = {
    editing,
    draft,
    openRow,
    consumeRefocus,
    onStartEdit: startEdit,
    onDraft: setDraft,
    onFinish: finish,
    onToggleRow: toggleRow,
    onCloseRow: closeRow,
    consumeStatusRefocus,
    onRemove,
  };

  if (rows.length === 0) return null;

  if (isPhone) {
    return (
      <ul className={styles.cards}>
        {rows.map((row) => (
          <ReviewCard
            key={row.rowNumber}
            row={row}
            result={results.get(row.rowNumber)}
            offices={offices}
            roles={roles}
            handlers={handlers}
          />
        ))}
      </ul>
    );
  }

  return (
    <div className={styles.scroll}>
      <table className={styles.table}>
        <thead>
          <tr>
            <th scope="col" className={`${styles.headCell} ${MARK_CLASS}`}>
              <span className={styles.sr}>Problem type</span>
            </th>
            <th scope="col" className={`${styles.headCell} ${styles.headRule} ${ROW_CLASS}`}>
              #
            </th>
            {REVIEW_COLUMNS.map((col) => (
              <th
                key={col.key}
                scope="col"
                className={`${styles.headCell} ${styles.headRule} ${COLUMN_CLASS[col.key] ?? ""}`}
              >
                {col.label}
              </th>
            ))}
            <th scope="col" className={`${styles.headCell} ${styles.statusHead} ${STATUS_CLASS}`}>
              Status
            </th>
            <th scope="col" className={`${styles.headCell} ${REMOVE_CLASS}`}>
              <span className={styles.sr}>Remove</span>
            </th>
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
              handlers={handlers}
            />
          ))}
        </tbody>
      </table>
    </div>
  );
}
