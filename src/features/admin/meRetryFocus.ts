// eslint-disable-next-line no-restricted-imports -- the effect only settles keyboard focus after a retry lands (UI lifecycle, not server data fetched here)
import { useEffect, useRef } from "react";

export type RetryTarget = "summary" | "month" | "leave" | "page";

export type RetryFocusState = {
  pending: RetryTarget | null;
  seenInFlight: boolean;
  dataAtRequest: unknown;
};

export const NO_RETRY: RetryFocusState = {
  pending: null,
  seenInFlight: false,
  dataAtRequest: null,
};

export function beginRetry(target: RetryTarget, data: unknown): RetryFocusState {
  return { pending: target, seenInFlight: false, dataAtRequest: data };
}

/** Decide whether a pending retry has settled. A stale idle render that runs
 *  before the router's loading transition (same data reference) must not settle
 *  the retry and focus the old failure alert; settle only once loading was seen
 *  or the loader produced different data. */
export function advanceRetryFocus(
  state: RetryFocusState,
  input: { routerIdle: boolean; data: unknown },
): { settle: RetryTarget | null; next: RetryFocusState } {
  if (state.pending === null) return { settle: null, next: state };
  if (!input.routerIdle) {
    return { settle: null, next: { ...state, seenInFlight: true } };
  }
  if (!state.seenInFlight && input.data === state.dataAtRequest) {
    return { settle: null, next: state };
  }
  return { settle: state.pending, next: NO_RETRY };
}

/**
 * Wires the retry-focus state machine to a route's loader data. The effect
 * runs every render so any stale idle pass before the router's loading
 * transition is checked by advanceRetryFocus rather than settling early.
 */
export function useMeRetryFocus<T>(
  data: T,
  routerIdle: boolean,
  onSettle: (target: RetryTarget, data: T) => void,
): { beginRetry: (target: RetryTarget) => void } {
  const state = useRef(NO_RETRY);
  const settleRef = useRef(onSettle);
  settleRef.current = onSettle;
  useEffect(() => {
    const { settle, next } = advanceRetryFocus(state.current, { routerIdle, data });
    state.current = next;
    if (settle !== null) settleRef.current(settle, data);
  });
  return {
    beginRetry(target) {
      state.current = beginRetry(target, data);
    },
  };
}
