import { afterEach, describe, expect, it } from "bun:test";
import { renderHook } from "@testing-library/react";
import { useRevalidateOnReturn } from "./useRevalidateOnReturn";

function setVisibility(state: "visible" | "hidden"): void {
  Object.defineProperty(document, "visibilityState", { value: state, configurable: true });
  document.dispatchEvent(new Event("visibilitychange"));
}

afterEach(() => setVisibility("visible"));

describe("useRevalidateOnReturn", () => {
  it("revalidates when the tab becomes visible and the check says yes", () => {
    let calls = 0;
    renderHook(() =>
      useRevalidateOnReturn(
        true,
        () => true,
        () => (calls += 1),
      ),
    );
    setVisibility("visible");
    expect(calls).toBe(1);
  });

  it("fires nothing when the check says no — a plain tab switch is free", () => {
    let calls = 0;
    renderHook(() =>
      useRevalidateOnReturn(
        true,
        () => false,
        () => (calls += 1),
      ),
    );
    setVisibility("visible");
    expect(calls).toBe(0);
  });

  it("fires nothing when the tab goes hidden, even if the check says yes", () => {
    let calls = 0;
    renderHook(() =>
      useRevalidateOnReturn(
        true,
        () => true,
        () => (calls += 1),
      ),
    );
    setVisibility("hidden");
    expect(calls).toBe(0);
  });

  it("fires nothing while disabled", () => {
    let calls = 0;
    renderHook(() =>
      useRevalidateOnReturn(
        false,
        () => true,
        () => (calls += 1),
      ),
    );
    setVisibility("visible");
    expect(calls).toBe(0);
  });

  it("reads the newest check at return time, not the one from the first render", () => {
    let calls = 0;
    const revalidate = (): number => (calls += 1);
    const hook = renderHook(({ yes }) => useRevalidateOnReturn(true, () => yes, revalidate), {
      initialProps: { yes: false },
    });
    hook.rerender({ yes: true });
    setVisibility("visible");
    expect(calls).toBe(1);
  });

  it("stops listening after unmount", () => {
    let calls = 0;
    const hook = renderHook(() =>
      useRevalidateOnReturn(
        true,
        () => true,
        () => (calls += 1),
      ),
    );
    hook.unmount();
    setVisibility("visible");
    expect(calls).toBe(0);
  });
});
