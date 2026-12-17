import type { SliceFailure } from "./slice";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function weeklyOffLabel(days: number[] | undefined): string {
  // An older payload may omit the list; that is "none", not a crash.
  if (days === undefined || days.length === 0) return "none";
  return days.map((d) => WEEKDAYS[d - 1] ?? String(d)).join(", ");
}

/** Plain-English copy for a failed slice: a product gate is not a server
 *  failure, and a 5xx/network read is never described as "not enabled". */
export function failureMessage(subject: string, failure: SliceFailure | undefined): string {
  switch (failure?.kind) {
    case "not_tracked":
      return "Attendance is not active for you yet.";
    case "disabled":
      return "This section is turned off by your company.";
    case "forbidden":
      return "You do not have permission to see this.";
    default:
      return `${subject} could not load.`;
  }
}
