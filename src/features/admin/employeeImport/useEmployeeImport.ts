// eslint-disable-next-line no-restricted-imports -- clearing a pending check on unmount is timer hygiene, not a data fetch (story 8 P2).
import { useCallback, useEffect, useReducer, useRef } from "react";
import { messageForError } from "../../../utils/errorMessages";
import { validateRows, type ImportRow, type ParseOutput } from "./employeeImportApi";
import { EMPTY_REVIEW, applyEdit, reviewReducer, type ReviewFilter } from "./importReducer";

/** Edits settle this long before the server is asked (P2). */
export const VALIDATE_DEBOUNCE_MS = 300;

/**
 * The review screen's state and its server re-check. Rows stay in memory only
 * (P5). Every change re-validates ALL rows, because one row can change another
 * row's result (duplicate mobile twins, managers). A response that is not the
 * latest is dropped (P2). The timer and controller are kept in refs: they are
 * UI timing, not server data.
 */
export function useEmployeeImport(token: string | null) {
  const [state, dispatch] = useReducer(reviewReducer, EMPTY_REVIEW);
  const seqRef = useRef(0);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const controllerRef = useRef<AbortController | null>(null);

  // Leaving the screen cancels a check that has not been sent yet, so it can
  // never fire on another screen (or after the browser's fetch was swapped).
  useEffect(
    () => () => {
      if (timerRef.current !== null) clearTimeout(timerRef.current);
      controllerRef.current?.abort();
    },
    [],
  );

  /** Asks the server about `rows`. Only the newest call may update the screen. */
  const check = useCallback(
    (rows: ImportRow[]) => {
      if (token === null) return;
      if (timerRef.current !== null) clearTimeout(timerRef.current);
      controllerRef.current?.abort();
      const seq = ++seqRef.current;
      dispatch({ type: "validateStarted", seq });
      timerRef.current = setTimeout(() => {
        timerRef.current = null;
        const ac = new AbortController();
        controllerRef.current = ac;
        validateRows(token, rows, ac.signal)
          .then((out) => {
            if (ac.signal.aborted) return;
            dispatch({ type: "validated", seq, results: out.results, counts: out.counts });
          })
          .catch((error: unknown) => {
            if (ac.signal.aborted) return;
            dispatch({ type: "validateFailed", seq, message: messageForError(error) });
          });
      }, VALIDATE_DEBOUNCE_MS);
    },
    [token],
  );

  const loadParsed = useCallback((fileName: string, out: ParseOutput) => {
    seqRef.current += 1;
    dispatch({
      type: "loaded",
      fileName,
      rows: out.rows,
      results: out.results,
      counts: out.counts,
      ignoredColumns: out.ignoredColumns,
    });
  }, []);

  const editCell = useCallback(
    (rowNumber: number, column: keyof ImportRow, value: string) => {
      dispatch({ type: "edited", rowNumber, column, value });
      // The reducer applied the edit; check the rows as they will be after it.
      const next = applyEdit(state.rows, rowNumber, column, value);
      check(next);
    },
    [check, state.rows],
  );

  const removeRow = useCallback(
    (rowNumber: number) => {
      dispatch({ type: "removed", rowNumber });
      check(state.rows.filter((r) => r.rowNumber !== rowNumber));
    },
    [check, state.rows],
  );

  const restoreRow = useCallback(() => {
    dispatch({ type: "restored" });
    const removed = state.removed;
    if (removed === null) return;
    const rows = [...state.rows];
    rows.splice(Math.min(removed.index, rows.length), 0, removed.row);
    check(rows);
  }, [check, state.removed, state.rows]);

  /** Runs the server check again on the rows held now (after a failed check). */
  const recheck = useCallback(() => check(state.rows), [check, state.rows]);

  const setFilter = useCallback((filter: ReviewFilter) => {
    dispatch({ type: "filtered", filter });
  }, []);

  const reset = useCallback(() => {
    if (timerRef.current !== null) clearTimeout(timerRef.current);
    controllerRef.current?.abort();
    seqRef.current += 1;
    dispatch({ type: "reset" });
  }, []);

  return { state, loadParsed, editCell, removeRow, restoreRow, recheck, setFilter, reset };
}
