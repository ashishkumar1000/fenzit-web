/**
 * The ESI exclusion roster's small pieces: the view filter, the initials
 * decoration, the two empty states, and the action result's shape. Kept out
 * of the component so the JSX stays the dialog and nothing else.
 */

/** The modal's view filter: by whether ESI can ever apply to the person. */
export type RosterScope = "all" | "with" | "missing";

export const ROSTER_SCOPES: ReadonlyArray<{ value: RosterScope; label: string }> = [
  { value: "all", label: "All" },
  { value: "with", label: "With ESI number" },
  { value: "missing", label: "Missing ESI number" },
];

/** Up to two initials for the roster row's art; a nameless row gets "?". */
export function initialsOf(name: string | null): string {
  const initials =
    name === null
      ? ""
      : name
          .trim()
          .split(/\s+/)
          .filter((part) => part !== "")
          .slice(0, 2)
          .map((part) => part[0]?.toUpperCase() ?? "")
          .join("");
  return initials === "" ? "?" : initials;
}

export function emptyTitle(needle: string, scope: RosterScope): string {
  if (needle !== "") return "No one matches";
  if (scope === "with") return "No employees have an ESI number";
  if (scope === "missing") return "Everyone has an ESI number";
  return "No one on the pay roster yet";
}

export function emptyDescription(needle: string, scope: RosterScope): string {
  if (needle !== "") return "Try a different name or employee code.";
  if (scope === "with") return "Add an ESI number in an employee's profile to include them here.";
  if (scope === "missing") return "ESI can apply to every employee on the pay roster.";
  return "Employees appear here once they are active on payroll.";
}

type EsiExclusionsResult =
  { kind: string; state: "done" } | { kind: string; state: "error"; message: string };

export function isEsiExclusionsResult(data: unknown, kind: string): data is EsiExclusionsResult {
  if (typeof data !== "object" || data === null) return false;
  return (data as { kind?: unknown }).kind === kind;
}
