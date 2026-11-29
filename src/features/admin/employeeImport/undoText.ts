import type { UndoBlocker } from "./employeeImportApi";

/** The first names a blocked undo lists before "and N more" (story 9 P4). */
export const BLOCKER_PREVIEW = 10;

/** The plain sentence for a blocked undo, with the first names and the rest counted. */
export function blockerText(blockers: UndoBlocker[]): string {
  const shown = blockers.slice(0, BLOCKER_PREVIEW).map((b) => b.name);
  const rest = blockers.length - shown.length;
  return rest > 0 ? `${shown.join(", ")}, and ${rest} more` : shown.join(", ");
}
