/** The action-result guard the run, approval and lock actions share: every
 *  payroll action answers `{ kind, state }`, and only those answers are read
 *  as results. */
export function isRunResult(
  data: unknown,
  kind: string,
): data is { kind: string; state: "done" } | { kind: string; state: "error"; message: string } {
  if (typeof data !== "object" || data === null) return false;
  return (data as { kind?: unknown }).kind === kind;
}
