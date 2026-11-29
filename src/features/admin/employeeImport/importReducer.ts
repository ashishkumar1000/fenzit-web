// The review screen's state (plan 8, P1, P2, P6). Pure: no React, no fetch.
// Rows are keyed by the sheet's rowNumber, never by array position, so a result
// always lands on its own row after a removal.

import type { ImportCounts, ImportRow, RowResult } from "./employeeImportApi";
import { rowLevel } from "./reviewRowStatus";

export type ReviewFilter = "all" | "errors" | "warnings" | "ready";

export type ReviewState = {
  /** The rows on screen, in sheet order. */
  rows: ImportRow[];
  results: Map<number, RowResult>;
  counts: ImportCounts | null;
  /** True while a validate call is pending or the results are stale (P2). */
  checking: boolean;
  /** Latest validate call. A response with an older number is dropped. */
  seq: number;
  filter: ReviewFilter;
  /** The last removed row, kept for the inline Undo line (P6). */
  removed: { row: ImportRow; index: number } | null;
  ignoredColumns: string[];
  fileName: string | null;
  /** The plain-English reason the last re-check failed, or null. */
  checkError: string | null;
};

export const EMPTY_REVIEW: ReviewState = {
  rows: [],
  results: new Map(),
  counts: null,
  checking: false,
  seq: 0,
  filter: "all",
  removed: null,
  ignoredColumns: [],
  fileName: null,
  checkError: null,
};

export type ReviewAction =
  | {
      type: "loaded";
      fileName: string;
      rows: ImportRow[];
      results: RowResult[];
      counts: ImportCounts;
      ignoredColumns: string[];
    }
  | { type: "edited"; rowNumber: number; column: keyof ImportRow; value: string }
  | { type: "removed"; rowNumber: number }
  | { type: "restored" }
  | { type: "validateStarted"; seq: number }
  | { type: "validated"; seq: number; results: RowResult[]; counts: ImportCounts }
  | { type: "validateFailed"; seq: number; message: string }
  | { type: "filtered"; filter: ReviewFilter }
  | { type: "reset" };

export function reviewReducer(state: ReviewState, action: ReviewAction): ReviewState {
  switch (action.type) {
    case "loaded":
      return {
        ...EMPTY_REVIEW,
        fileName: action.fileName,
        rows: action.rows,
        results: new Map(action.results.map((r) => [r.rowNumber, r])),
        counts: action.counts,
        ignoredColumns: action.ignoredColumns,
        seq: state.seq + 1,
      };
    case "edited":
      return {
        ...state,
        rows: applyEdit(state.rows, action.rowNumber, action.column, action.value),
        checking: true,
        seq: state.seq + 1,
      };
    case "removed": {
      const index = state.rows.findIndex((r) => r.rowNumber === action.rowNumber);
      if (index < 0) return state;
      return {
        ...state,
        rows: state.rows.filter((r) => r.rowNumber !== action.rowNumber),
        removed: { row: state.rows[index], index },
        checking: true,
        seq: state.seq + 1,
      };
    }
    case "restored": {
      if (state.removed === null) return state;
      const { row, index } = state.removed;
      const rows = [...state.rows];
      rows.splice(Math.min(index, rows.length), 0, row);
      return { ...state, rows, removed: null, checking: true, seq: state.seq + 1 };
    }
    case "validateStarted":
      return { ...state, checking: true, seq: action.seq };
    case "validated": {
      if (action.seq !== state.seq) return state;
      return {
        ...state,
        results: new Map(action.results.map((r) => [r.rowNumber, r])),
        counts: action.counts,
        checking: false,
        checkError: null,
      };
    }
    case "validateFailed":
      if (action.seq !== state.seq) return state;
      return { ...state, checking: false, checkError: action.message };
    case "filtered":
      return { ...state, filter: action.filter };
    case "reset":
      return EMPTY_REVIEW;
  }
}

/**
 * One cell's new value. A retyped cell is text now, so its old numeric verdict
 * must go; every other column keeps its own. Used by the reducer and by the
 * re-check that follows, so the two can never disagree.
 */
export function applyEdit(
  rows: ImportRow[],
  rowNumber: number,
  column: keyof ImportRow,
  value: string,
): ImportRow[] {
  return rows.map((r) =>
    r.rowNumber === rowNumber
      ? {
          ...r,
          [column]: value,
          numericColumns: r.numericColumns?.filter((k) => k !== column),
        }
      : r,
  );
}

/** The rows the filter chip shows, in sheet order. */
export function visibleRows(state: ReviewState): ImportRow[] {
  if (state.filter === "all") return state.rows;
  const want = state.filter === "ready" ? "ready" : state.filter === "errors" ? "error" : "warning";
  return state.rows.filter((r) => rowLevel(state.results.get(r.rowNumber)) === want);
}
