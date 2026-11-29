/**
 * Reviews tab URL ↔ BE query. The page's address is user-editable, so every
 * value is checked here and a bad one is dropped (never forwarded as a 422).
 */

export const REVIEW_PAGE_SIZES = [25, 50, 75, 100] as const;
export const REPLY_MAX = 350;

export interface ReviewFilters {
  stars: number[];
  unreplied: boolean;
  versionCode: string;
  q: string;
  limit: number;
}

export function filtersFromUrl(params: URLSearchParams): ReviewFilters {
  const stars = [
    ...new Set(
      params
        .getAll("stars")
        .flatMap((v) => v.split(","))
        .filter((v) => /^[1-5]$/.test(v))
        .map(Number),
    ),
  ].sort();
  const version = params.get("version") ?? "";
  const limit = Number(params.get("limit"));
  return {
    stars,
    unreplied: params.get("unreplied") === "1",
    versionCode: /^\d{1,9}$/.test(version) && Number(version) > 0 ? version : "",
    q: (params.get("q") ?? "").trim().slice(0, 100),
    limit: (REVIEW_PAGE_SIZES as readonly number[]).includes(limit) ? limit : REVIEW_PAGE_SIZES[0],
  };
}

/** The BE's own query shape (reviews-query.dto.ts). */
export function beQuery(f: ReviewFilters): URLSearchParams {
  const q = new URLSearchParams();
  if (f.stars.length > 0 && f.stars.length < 5) q.set("stars", f.stars.join(","));
  if (f.unreplied) q.set("replied", "false");
  if (f.versionCode) q.set("versionCode", f.versionCode);
  if (f.q) q.set("q", f.q);
  q.set("limit", String(f.limit));
  return q;
}

/** The page address for a set of filters (keeps `tab=reviews`). */
export function reviewsHref(f: ReviewFilters): string {
  const q = new URLSearchParams({ tab: "reviews" });
  for (const s of f.stars) q.append("stars", String(s));
  if (f.unreplied) q.set("unreplied", "1");
  if (f.versionCode) q.set("version", f.versionCode);
  if (f.q) q.set("q", f.q);
  if (f.limit !== REVIEW_PAGE_SIZES[0]) q.set("limit", String(f.limit));
  return `?${q.toString()}`;
}

/** Next "Show more" size, or null at the server's cap. */
export function nextLimit(limit: number): number | null {
  const i = (REVIEW_PAGE_SIZES as readonly number[]).indexOf(limit);
  return REVIEW_PAGE_SIZES[i + 1] ?? null;
}

/** Browsers post textarea breaks as CRLF; the BE allows only \n. */
export function normaliseReply(text: string): string {
  return text.replace(/\r\n?/g, "\n").trim();
}

export function replyError(text: string): string | null {
  const value = normaliseReply(text);
  if (value === "") return "Write a reply first.";
  if (value.length > REPLY_MAX) return `Keep the reply to ${REPLY_MAX} characters or fewer.`;
  // Line breaks are fine; tabs and other control characters are refused by the server.
  if (/[^\P{Cc}\n]/u.test(value)) return "Use plain text only: no tabs or special characters.";
  return null;
}
