import { ApiError, apiFetch, createApiFetch } from "../../../services/api";

/**
 * Staff-only Google Play reads and writes (fenzit-be `admin/play/*`). The BE
 * owns the Play keys and the sync; the page only reads its snapshots. Every
 * read carries an Envelope: the data, when it was synced, and why it may be missing.
 */

export type EnvelopeError = "permission" | "unavailable" | "not_configured" | null;

export interface Envelope<T> {
  data: T | null;
  fetchedAt: string | null;
  stale: boolean;
  error: EnvelopeError;
}

export interface TrackRelease {
  name: string | null;
  versionCodes: number[];
  /** draft | inProgress | halted | completed */
  status: string;
  userFraction: number | null;
  inAppUpdatePriority: number;
  releaseNotes: Array<{ language: string; text: string }>;
  lifecycle: string | null;
}
export interface TrackRow {
  track: string;
  releases: TrackRelease[];
}
export interface ListingPayload {
  defaultLanguage: string | null;
  contactEmail: string | null;
  contactWebsite: string | null;
  listings: Array<{ language: string; title: string; shortDescription: string }>;
  countries: number | null;
}
export interface AnomalyRow {
  metricSet: string | null;
  metric: string | null;
  value: number | null;
  startDate: string | null;
}
interface VitalsDay {
  date: string;
  rate: number | null;
  rawRate: number | null;
  rate28d: number | null;
  users: number | null;
}
export interface VitalsSeries {
  daily: VitalsDay[];
  byVersion: Array<{ versionCode: string; rate: number | null; users: number | null }>;
}
/** Rates are fractions (0.0109 = 1.09%). */
export interface VitalsPayload {
  crash: VitalsSeries;
  anr: VitalsSeries;
  slowStart: number | null;
  slowRendering: number | null;
}
export interface IssueRow {
  type: string | null;
  cause: string | null;
  location: string | null;
  users: number;
  reports: number;
  lastSeen: string | null;
  firstVersionCode: string | null;
  lastVersionCode: string | null;
  link: string | null;
}

export interface PlayOverview {
  tracks: Envelope<TrackRow[]>;
  listing: Envelope<ListingPayload>;
  anomalies: Envelope<AnomalyRow[]>;
}
export interface PlayVitals {
  vitals: Envelope<VitalsPayload>;
  issues: Envelope<IssueRow[]>;
  thresholds: { crash: number; anr: number };
}

export interface Review {
  reviewId: string;
  author: string | null;
  stars: number;
  text: string;
  language: string | null;
  versionName: string | null;
  versionCode: number | null;
  device: string | null;
  androidVersion: number | null;
  thumbsUp: number;
  updatedAt: string;
  replyText: string | null;
  replyUpdatedAt: string | null;
}
export interface ReviewsSummary {
  count: number;
  avgStars: number | null;
  unreplied: number;
  byStar: number[];
}
export interface ReviewsPage {
  items: Review[];
  nextCursor: string | null;
  summary: ReviewsSummary;
  sync: Envelope<unknown>;
}

export type SyncKind = "tracks" | "listing" | "vitals" | "issues" | "anomalies" | "reviews";
export type RolloutAction = "set_fraction" | "halt" | "resume" | "complete";
export interface RolloutResult {
  changed: boolean;
  status: string;
  userFraction: number | null;
}

const BASE = "/api/v1/admin/play";
/** Rollout and reply make several Google calls inside one request. */
export const PLAY_WRITE_TIMEOUT_MS = 30_000;
const slowFetch = createApiFetch({ timeoutMs: PLAY_WRITE_TIMEOUT_MS });

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;
const str = (v: unknown): string | null => (typeof v === "string" ? v : null);
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const unreadable = () => new ApiError(0, "The server sent a response the app could not read.");

/** The envelope's frame is checked; the payload is trusted to the BE's typed snapshot. */
function envelope<T>(value: unknown): Envelope<T> {
  if (!isRecord(value) || typeof value.stale !== "boolean") throw unreadable();
  const error = value.error;
  const known = ["permission", "unavailable", "not_configured"];
  return {
    data: (value.data ?? null) as T | null,
    fetchedAt: str(value.fetchedAt),
    stale: value.stale,
    error: typeof error === "string" && known.includes(error) ? (error as EnvelopeError) : null,
  };
}

export async function fetchPlayOverview(
  token: string,
  signal?: AbortSignal,
): Promise<PlayOverview> {
  const body = await apiFetch<unknown>(`${BASE}/overview`, { headers: auth(token), signal });
  if (!isRecord(body)) throw unreadable();
  return {
    tracks: envelope<TrackRow[]>(body.tracks),
    listing: envelope<ListingPayload>(body.listing),
    anomalies: envelope<AnomalyRow[]>(body.anomalies),
  };
}

export async function fetchPlayVitals(token: string, signal?: AbortSignal): Promise<PlayVitals> {
  const body = await apiFetch<unknown>(`${BASE}/vitals`, { headers: auth(token), signal });
  if (!isRecord(body) || !isRecord(body.thresholds)) throw unreadable();
  return {
    vitals: envelope<VitalsPayload>(body.vitals),
    issues: envelope<IssueRow[]>(body.issues),
    thresholds: {
      crash: num(body.thresholds.crash) ?? 0.0109,
      anr: num(body.thresholds.anr) ?? 0.0047,
    },
  };
}

function review(row: unknown): Review | null {
  if (!isRecord(row) || typeof row.review_id !== "string") return null;
  const stars = num(row.star_rating);
  const updatedAt = str(row.review_updated_at);
  if (stars === null || updatedAt === null) return null;
  return {
    reviewId: row.review_id,
    author: str(row.author_name),
    stars,
    text: str(row.text) ?? "",
    language: str(row.language),
    versionName: str(row.app_version_name),
    versionCode: num(row.app_version_code),
    device: str(row.device),
    androidVersion: num(row.android_os_version),
    thumbsUp: num(row.thumbs_up) ?? 0,
    updatedAt,
    replyText: str(row.reply_text),
    replyUpdatedAt: str(row.reply_updated_at),
  };
}

/** `query` is already cleaned by the loader (reviewsQuery.ts). */
export async function fetchPlayReviews(
  token: string,
  query: URLSearchParams,
  signal?: AbortSignal,
): Promise<ReviewsPage> {
  const qs = query.toString();
  const body = await apiFetch<unknown>(`${BASE}/reviews${qs ? `?${qs}` : ""}`, {
    headers: auth(token),
    signal,
  });
  if (!isRecord(body) || !Array.isArray(body.items) || !isRecord(body.summary)) throw unreadable();
  const s = body.summary;
  const byStar = Array.isArray(s.byStar) ? s.byStar.map((n) => num(n) ?? 0) : [];
  return {
    items: body.items.map(review).filter((r): r is Review => r !== null),
    nextCursor: str(body.nextCursor),
    summary: {
      count: num(s.count) ?? 0,
      avgStars: num(s.avgStars),
      unreplied: num(s.unreplied) ?? 0,
      byStar: [0, 1, 2, 3, 4].map((i) => byStar[i] ?? 0),
    },
    sync: envelope<unknown>(body.sync),
  };
}

export function replyToReview(token: string, reviewId: string, replyText: string) {
  return slowFetch<{ replyText: string; replyUpdatedAt: string }>(
    `${BASE}/reviews/${encodeURIComponent(reviewId)}/reply`,
    {
      method: "POST",
      headers: { ...auth(token), "Content-Type": "application/json" },
      body: JSON.stringify({ replyText }),
    },
  );
}

export function updateRollout(
  token: string,
  body: { action: RolloutAction; userFraction?: number; expectedVersionCode: number },
) {
  return slowFetch<RolloutResult>(`${BASE}/releases/production/rollout`, {
    method: "POST",
    headers: { ...auth(token), "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export function refreshPlay(token: string, kinds: SyncKind[]) {
  return apiFetch<{ started: SyncKind[]; skipped: SyncKind[] }>(`${BASE}/refresh`, {
    method: "POST",
    headers: { ...auth(token), "Content-Type": "application/json" },
    body: JSON.stringify({ kinds }),
  });
}
