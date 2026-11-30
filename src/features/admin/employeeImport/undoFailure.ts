import { ApiError } from "../../../services/api";
import { messageForError } from "../../../utils/errorMessages";
import type { UndoBlocker } from "./employeeImportApi";

export type UndoFailure =
  | { kind: "blocked"; message: string; blockers: UndoBlocker[] }
  | { kind: "already" }
  | { kind: "other"; message: string };

/**
 * The one reading of an undo failure, so the batch page and the history panel
 * cannot drift on the refusal copy or the blocker plumbing.
 */
export function undoFailure(error: unknown): UndoFailure {
  if (error instanceof ApiError && error.errorCode === "IMPORT_UNDO_BLOCKED") {
    const body = error.body as { blockers?: UndoBlocker[] } | undefined;
    return {
      kind: "blocked",
      message:
        "These employees are already using Fenzit, so this import cannot be reversed. No changes were made.",
      blockers: Array.isArray(body?.blockers) ? body.blockers : [],
    };
  }
  if (error instanceof ApiError && error.errorCode === "IMPORT_ALREADY_UNDONE") {
    return { kind: "already" };
  }
  return { kind: "other", message: messageForError(error) };
}
