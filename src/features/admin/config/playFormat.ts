import type { TrackRelease, TrackRow } from "./playApi";

/** Pure display helpers for the Play Console and Reviews tabs. */

/** 0.0109 → "1.09%"; small rates keep two decimals, whole shares none. */
export function percent(fraction: number | null, digits = 2): string {
  if (fraction === null) return "—";
  return `${(fraction * 100).toFixed(digits)}%`;
}

/** "just now", "12 min ago", "3 h ago", "2 days ago", or the date past a week. */
export function timeAgo(iso: string | null, now = Date.now()): string {
  if (iso === null) return "never";
  const at = new Date(iso).getTime();
  if (Number.isNaN(at)) return "unknown";
  const min = Math.round((now - at) / 60_000);
  if (min < 1) return "just now";
  if (min < 60) return `${min} min ago`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  if (d <= 7) return `${d} ${d === 1 ? "day" : "days"} ago`;
  return shortDate(iso);
}

export function shortDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

const TRACK_LABEL: Record<string, string> = {
  production: "Production",
  beta: "Open testing",
  alpha: "Closed testing",
  internal: "Internal testing",
};
const TRACK_ORDER = ["production", "beta", "alpha", "internal"];

export function trackLabel(track: string): string {
  return TRACK_LABEL[track] ?? track;
}

/** Known tracks first in Play's order, any custom track after. */
export function sortTracks(rows: TrackRow[]): TrackRow[] {
  const rank = (t: string) => {
    const i = TRACK_ORDER.indexOf(t);
    return i === -1 ? TRACK_ORDER.length : i;
  };
  return [...rows].sort((a, b) => rank(a.track) - rank(b.track));
}

export type PillTone = "good" | "progress" | "warn" | "bad" | "neutral";

/** The release's pill: review state first (in review / rejected), then the track status. */
export function releasePill(r: TrackRelease): { label: string; tone: PillTone } {
  if (r.lifecycle === "IN_REVIEW") return { label: "In review", tone: "warn" };
  if (r.lifecycle === "NOT_APPROVED" || r.lifecycle === "REJECTED") {
    return { label: "Rejected", tone: "bad" };
  }
  switch (r.status) {
    case "completed":
      return { label: "Live for everyone", tone: "good" };
    case "inProgress":
      return { label: `Rolling out ${percent(r.userFraction, 0)}`, tone: "progress" };
    case "halted":
      return { label: `Halted at ${percent(r.userFraction, 0)}`, tone: "bad" };
    case "draft":
      return { label: "Draft", tone: "neutral" };
    default:
      return { label: r.status || "Unknown", tone: "neutral" };
  }
}

/** The release staff act on: the production inProgress/halted one, if any. */
export function activeRollout(rows: TrackRow[] | null): TrackRelease | null {
  const prod = rows?.find((r) => r.track === "production");
  return prod?.releases.find((r) => r.status === "inProgress" || r.status === "halted") ?? null;
}

/** What a track column shows first: the active rollout, else the live one, else the newest. */
export function headlineRelease(row: TrackRow): TrackRelease | null {
  const pick = (s: string) => row.releases.find((r) => r.status === s);
  return pick("inProgress") ?? pick("halted") ?? pick("completed") ?? row.releases[0] ?? null;
}

export function releaseNote(r: TrackRelease): string | null {
  const note = r.releaseNotes.find((n) => n.language === "en-US") ?? r.releaseNotes[0];
  const text = note?.text.trim();
  return text ? text : null;
}

/** Last non-null value, for "current" readings out of a daily series. */
export function lastValue(values: Array<number | null>): number | null {
  for (let i = values.length - 1; i >= 0; i -= 1) {
    const v = values[i];
    if (v !== null && v !== undefined) return v;
  }
  return null;
}

/**
 * Nulls carry the previous value so the chart line does not drop to zero.
 * Leading nulls take the first real reading, since there is no earlier value.
 */
export function carryForward(values: Array<number | null>): number[] {
  const first = values.find((v): v is number => v !== null) ?? 0;
  let last = first;
  return values.map((v) => {
    if (v !== null) last = v;
    return last;
  });
}

/** Only Play Console links are ever rendered. */
export function safePlayLink(link: string | null): string | null {
  return link !== null && /^https:\/\/play\.google\.com\//.test(link) ? link : null;
}

export function safeHttpsLink(link: string | null): string | null {
  if (link === null) return null;
  try {
    return new URL(link).protocol === "https:" ? link : null;
  } catch {
    return null;
  }
}
