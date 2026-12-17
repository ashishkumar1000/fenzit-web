// eslint-disable-next-line no-restricted-imports -- the effect only clears its pending recheck timeouts on unmount (UI lifecycle, not server data fetched here)
import { useEffect, useRef, useState } from "react";
import { useFetcher, useLocation, useRevalidator } from "react-router";
import { SyncGlyph } from "../configGlyphs";
import type { SyncKind } from "../playApi";
import type { PlayActionData } from "../playActions";
import { timeAgo } from "../playFormat";
import styles from "./SyncStamp.module.css";

/** The BE answers 202 and syncs in the background; the page reads again twice. */
const RECHECK_MS = [8_000, 20_000];

/**
 * "Synced 12 min ago" + Refresh. The stamp turns amber when the data is
 * stale. After a refresh it says "Syncing…" until a newer fetchedAt lands.
 */
export function SyncStamp({
  fetchedAt,
  stale,
  kinds,
}: {
  fetchedAt: string | null;
  stale: boolean;
  kinds: SyncKind[];
}) {
  const fetcher = useFetcher<PlayActionData>();
  const location = useLocation();
  const revalidator = useRevalidator();
  // The fetchedAt seen when Refresh was pressed; "syncing" until it moves or the rechecks end.
  const [waitingFrom, setWaitingFrom] = useState<string | null | undefined>(undefined);
  const timers = useRef<number[]>([]);
  useEffect(
    () => () => {
      timers.current.forEach((id) => window.clearTimeout(id));
      timers.current = [];
    },
    [],
  );

  const result = fetcher.data?.kind === "refresh" ? fetcher.data : undefined;
  const allSkipped =
    result?.state === "started" && result.started.length === 0 && result.skipped.length > 0;
  const syncing =
    fetcher.state !== "idle" ||
    (result?.state !== "error" &&
      waitingFrom !== undefined &&
      waitingFrom === fetchedAt &&
      !allSkipped);

  const refresh = () => {
    setWaitingFrom(fetchedAt);
    fetcher.submit(
      { intent: "refresh", kinds: kinds.join(",") },
      { method: "post", action: `${location.pathname}${location.search}` },
    );
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current = RECHECK_MS.map((ms, i) =>
      window.setTimeout(() => {
        revalidator.revalidate();
        if (i === RECHECK_MS.length - 1) setWaitingFrom(undefined);
      }, ms),
    );
  };

  const label = syncing
    ? "Syncing with Google Play…"
    : allSkipped
      ? "Refreshed in the last 10 minutes"
      : result?.state === "error"
        ? result.message
        : fetchedAt === null
          ? "Not synced yet"
          : `Synced ${timeAgo(fetchedAt)}`;

  return (
    <div className={styles.wrap}>
      <span
        className={stale && !syncing ? styles.stampStale : styles.stamp}
        role="status"
        aria-live="polite"
      >
        <span className={syncing ? styles.dotLive : stale ? styles.dotStale : styles.dot} />
        {label}
        {stale && !syncing ? " · may be out of date" : ""}
      </span>
      <button
        type="button"
        className={styles.button}
        onClick={refresh}
        disabled={syncing}
        aria-label={syncing ? "Refreshing from Google Play" : "Refresh from Google Play"}
      >
        <SyncGlyph size={18} className={syncing ? styles.spin : undefined} />
        <span className={styles.buttonText}>Refresh</span>
      </button>
    </div>
  );
}
