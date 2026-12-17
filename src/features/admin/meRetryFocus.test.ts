import { describe, expect, it } from "bun:test";
import { act, renderHook } from "@testing-library/react";
import {
  advanceRetryFocus,
  beginRetry,
  NO_RETRY,
  useMeRetryFocus,
  type RetryTarget,
} from "./meRetryFocus";

const dataAtRequest = { state: "failed" };

describe("beginRetry", () => {
  it("records the target and data with no flight observed yet", () => {
    expect(beginRetry("month", dataAtRequest)).toEqual({
      pending: "month",
      seenInFlight: false,
      dataAtRequest,
    });
  });
});

describe("useMeRetryFocus", () => {
  it("ignores a stale idle pass, then settles once loading was seen", () => {
    const settled: Array<{ target: RetryTarget; data: typeof dataAtRequest }> = [];
    const { result, rerender } = renderHook(
      ({ data, routerIdle }: { data: typeof dataAtRequest; routerIdle: boolean }) =>
        useMeRetryFocus(data, routerIdle, (target, data) => settled.push({ target, data })),
      { initialProps: { data: dataAtRequest, routerIdle: true } },
    );
    act(() => {
      result.current.beginRetry("month");
    });
    rerender({ data: dataAtRequest, routerIdle: true });
    expect(settled).toEqual([]);
    rerender({ data: dataAtRequest, routerIdle: false });
    expect(settled).toEqual([]);
    rerender({ data: dataAtRequest, routerIdle: true });
    expect(settled).toEqual([{ target: "month", data: dataAtRequest }]);
    // Later renders do not repeat the settled focus move.
    rerender({ data: dataAtRequest, routerIdle: true });
    expect(settled).toHaveLength(1);
  });

  it("settles an idle pass when the loader produced fresh data", () => {
    const fresh = { state: "ok" };
    const settled: RetryTarget[] = [];
    const { result, rerender } = renderHook(
      ({ data, routerIdle }: { data: typeof dataAtRequest; routerIdle: boolean }) =>
        useMeRetryFocus(data, routerIdle, (target) => {
          settled.push(target);
        }),
      { initialProps: { data: dataAtRequest, routerIdle: true } },
    );
    act(() => {
      result.current.beginRetry("leave");
    });
    rerender({ data: fresh, routerIdle: true });
    expect(settled).toEqual(["leave"]);
  });
});

describe("advanceRetryFocus", () => {
  it("does nothing when no retry is pending, whether idle or loading", () => {
    expect(advanceRetryFocus(NO_RETRY, { routerIdle: true, data: dataAtRequest })).toEqual({
      settle: null,
      next: NO_RETRY,
    });
    expect(advanceRetryFocus(NO_RETRY, { routerIdle: false, data: dataAtRequest })).toEqual({
      settle: null,
      next: NO_RETRY,
    });
  });

  it("does not settle on a stale idle render before the loading transition", () => {
    const pending = beginRetry("month", dataAtRequest);
    const result = advanceRetryFocus(pending, { routerIdle: true, data: dataAtRequest });
    // The old failure alert must not be focused while the retry has not started.
    expect(result.settle).toBeNull();
    expect(result.next).toEqual(pending);
  });

  it("marks the retry in flight when the router is loading and does not settle yet", () => {
    const pending = beginRetry("leave", dataAtRequest);
    const result = advanceRetryFocus(pending, { routerIdle: false, data: dataAtRequest });
    expect(result.settle).toBeNull();
    expect(result.next).toEqual({ ...pending, seenInFlight: true });
    // Pure update: the previous state object is untouched.
    expect(pending).toEqual({ pending: "leave", seenInFlight: false, dataAtRequest });
  });

  it("settles once loading was seen, even when the loader returns the same object", () => {
    const loading = advanceRetryFocus(beginRetry("page", dataAtRequest), {
      routerIdle: false,
      data: dataAtRequest,
    }).next;
    const result = advanceRetryFocus(loading, { routerIdle: true, data: dataAtRequest });
    expect(result.settle).toBe("page");
    expect(result.next).toEqual(NO_RETRY);
  });

  it("settles an idle render with different data even if loading was never observed", () => {
    const pending = beginRetry("summary", dataAtRequest);
    const nextData = { state: "ok" };
    const result = advanceRetryFocus(pending, { routerIdle: true, data: nextData });
    expect(result.settle).toBe("summary");
    expect(result.next).toEqual(NO_RETRY);
  });

  it("does not settle twice: cleared state ignores later idle renders", () => {
    const settled = advanceRetryFocus(
      { pending: "month", seenInFlight: true, dataAtRequest },
      { routerIdle: true, data: dataAtRequest },
    );
    expect(
      advanceRetryFocus(settled.next, { routerIdle: true, data: dataAtRequest }).settle,
    ).toBeNull();
  });

  it.each(["summary", "month", "leave", "page"] as RetryTarget[])(
    "settles the %s target after data changes",
    (target) => {
      const result = advanceRetryFocus(beginRetry(target, dataAtRequest), {
        routerIdle: true,
        data: { state: "ok" },
      });
      expect(result.settle).toBe(target);
    },
  );
});
