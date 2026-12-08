// eslint-disable-next-line no-restricted-imports -- the progress poll is a UI timer, not a page-load fetch (story 9 P2).
import { useEffect, useRef, useState } from "react";
import { useOnlineStatus } from "../../../hooks/useOnlineStatus";
import { ApiError } from "../../../services/api";
import { clearSession } from "../../../services/session";
import { messageForError } from "../../../utils/errorMessages";
import { fetchBatch, type BatchStatusView } from "./employeeImportApi";

/** Polls every 1.5 s, backing off to 5 s after 30 s (story 9 scope). */
export function pollDelayMs(elapsedMs: number): number {
  return elapsedMs < 30_000 ? 1_500 : 5_000;
}

/** A finished batch stops the poll. "running" is the only state that keeps it going. */
export function isTerminal(status: BatchStatusView["status"]): boolean {
  return status !== "running";
}

/** A glitch is retried; this many failures in a row show the error. */
export const MAX_POLL_FAILURES = 3;

export type PollState =
  | { phase: "loading" }
  | { phase: "ready"; batch: BatchStatusView }
  /** `permanent` = retrying cannot help (a 4xx other than the rate limit):
   *  the batch is gone or refused, so the page must offer the way back
   *  instead of a retry that would loop. */
  | { phase: "error"; message: string; signedOut: boolean; permanent: boolean };

/**
 * Polls one batch until it finishes. Runs a timer and an AbortController in
 * refs; the timer is UI timing, not server data, so this one effect is the
 * justified exception (standard §6). It pauses while the tab is hidden or the
 * browser is offline, and refetches on return. `initial` is the loader's copy,
 * so the first paint has data and the first poll waits one interval.
 */
export function useBatchPolling(
  token: string,
  batchId: string,
  retryKey = 0,
  initial?: BatchStatusView,
): PollState {
  const [state, setState] = useState<PollState>(
    initial !== undefined ? { phase: "ready", batch: initial } : { phase: "loading" },
  );
  const online = useOnlineStatus();
  const startedAt = useRef<number | null>(null);
  const seed = useRef(initial);

  useEffect(() => {
    if (!online) return;
    if (startedAt.current === null) startedAt.current = Date.now();
    let cancelled = false;
    let inFlight = false;
    let failures = 0;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const ac = new AbortController();

    function later() {
      const elapsed = Date.now() - (startedAt.current ?? Date.now());
      timer = setTimeout(tick, pollDelayMs(elapsed));
    }

    async function tick() {
      timer = null;
      // Hidden: no request; visibilitychange below resumes. In flight: that call schedules the next.
      if (cancelled || inFlight || document.hidden) return;
      inFlight = true;
      try {
        const batch = await fetchBatch(token, batchId, ac.signal);
        if (cancelled) return;
        failures = 0;
        setState({ phase: "ready", batch });
        if (!isTerminal(batch.status)) later();
      } catch (error) {
        if (cancelled || ac.signal.aborted) return;
        failures += 1;
        const permanent =
          error instanceof ApiError &&
          error.status >= 400 &&
          error.status < 500 &&
          error.status !== 429;
        // A 401 means the token is dead: retrying cannot help, so the page sends the user to sign in.
        const signedOut = error instanceof ApiError && error.status === 401;
        if (signedOut) clearSession();
        // One bad poll keeps the last good view; a run of them, or a 4xx, shows the error.
        if (permanent || failures >= MAX_POLL_FAILURES) {
          setState({ phase: "error", message: messageForError(error), signedOut, permanent });
        } else {
          later();
        }
      } finally {
        inFlight = false;
      }
    }

    function onVisible() {
      if (document.hidden) return;
      if (timer !== null) clearTimeout(timer);
      void tick();
    }

    const first = seed.current;
    seed.current = undefined;
    if (first === undefined) void tick();
    else if (!isTerminal(first.status)) later();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      ac.abort();
      if (timer !== null) clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [token, batchId, online, retryKey]);

  return state;
}
