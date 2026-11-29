import type { ImportRow, InviteMode } from "./employeeImportApi";

/**
 * The idempotency key for one confirm attempt (story 9 P1). It is kept while
 * the rows, the invite mode and the file stay the same. Any edit, removal or
 * mode change means a new attempt, so the key is dropped.
 */
export function confirmFingerprint(fileName: string, mode: InviteMode, rows: ImportRow[]): string {
  return JSON.stringify([fileName, mode, rows]);
}

/** A new key per attempt. crypto.randomUUID is the standard browser call. */
export function newIdempotencyKey(): string {
  return crypto.randomUUID();
}
