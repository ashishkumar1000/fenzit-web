import type { ImportRow, RowResult } from "./employeeImportApi";

export type Cell = { rowNumber: number; key: keyof ImportRow };
export type Office = { id: string; name: string };

/** The single open-cell state lives in ReviewTable; rows and cards only read it. */
export type ReviewHandlers = {
  editing: Cell | null;
  draft: string;
  openRow: number | null;
  /** True on the one cell that should take focus back after Enter or Escape. */
  consumeRefocus: (rowNumber: number, key: keyof ImportRow) => boolean;
  onStartEdit: (cell: Cell, current: string) => void;
  onDraft: (value: string) => void;
  /** `focusCell` is false for a blur save: focus belongs wherever the user clicked. */
  onFinish: (cell: Cell, current: string, save: boolean, focusCell: boolean) => void;
  onToggleRow: (rowNumber: number) => void;
  onCloseRow: (rowNumber: number) => void;
  consumeStatusRefocus: (rowNumber: number) => boolean;
  onRemove: (rowNumber: number) => void;
};

export type ReviewRowProps = {
  row: ImportRow;
  result: RowResult | undefined;
  offices: Office[];
  roles: readonly string[];
  handlers: ReviewHandlers;
};
