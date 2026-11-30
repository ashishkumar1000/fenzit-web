import type { KeyboardEvent } from "react";
import type { ReviewColumn } from "./reviewColumns";
import { editorHelp } from "./reviewColumns";
import styles from "./CellEditor.module.css";

type Office = { id: string; name: string };

type Props = {
  column: ReviewColumn;
  rowNumber: number;
  draft: string;
  offices: Office[];
  roles: readonly string[];
  onDraft: (value: string) => void;
  /** The path that ended the edit: only Enter and Escape take focus back. */
  onSave: (via: "enter" | "blur") => void;
  onCancel: () => void;
  /** The table saves on blur; a card has its own Save button, so it must not. */
  saveOnBlur: boolean;
};

/** The in-place editor for one cell. Enter saves, Escape cancels, never both. */
export function CellEditor({
  column,
  rowNumber,
  draft,
  offices,
  roles,
  onDraft,
  onSave,
  onCancel,
  saveOnBlur,
}: Props) {
  const common = {
    "aria-label": `${column.label}, row ${rowNumber}`,
    value: draft,
    autoFocus: true,
    className: styles.input,
    onBlur: saveOnBlur ? () => onSave("blur") : undefined,
    onKeyDown: (e: KeyboardEvent<HTMLInputElement | HTMLSelectElement>) => {
      // The default Enter action would activate the cell button that focus
      // returns to, re-opening the editor the user just closed.
      if (e.key === "Enter") {
        e.preventDefault();
        onSave("enter");
      }
      if (e.key === "Escape") {
        e.preventDefault();
        onCancel();
      }
    },
  };

  const help = editorHelp(column.key);
  return (
    <div className={styles.editor}>
      {column.key === "role" ? (
        <select {...common} onChange={(e) => onDraft(e.target.value)}>
          <option value="">Select access type</option>
          {roles.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </select>
      ) : column.key === "office" ? (
        <select {...common} onChange={(e) => onDraft(e.target.value)}>
          <option value="">Select office</option>
          {offices.map((o) => (
            <option key={o.id} value={o.name}>
              {o.name}
            </option>
          ))}
        </select>
      ) : (
        <input
          {...common}
          onChange={(e) => onDraft(e.target.value)}
          // Select the seeded text once, when the editor takes focus. A ref
          // callback here ran on every render, so each keystroke selected the
          // whole field again and the next character wiped it.
          onFocus={(e) => e.currentTarget.select()}
        />
      )}
      {help !== null ? <p className={styles.help}>{help}</p> : null}
    </div>
  );
}
