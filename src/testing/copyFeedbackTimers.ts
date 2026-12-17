import { COPY_FEEDBACK_MS } from "../features/admin/components/CopyPhoneButton";

/**
 * Captures the copy-feedback reset timers (`COPY_FEEDBACK_MS` delays) without
 * waiting in real time. Other timers fall through to the real implementations.
 */
export function captureCopyFeedbackTimers() {
  const realSetTimeout = globalThis.setTimeout;
  const realClearTimeout = globalThis.clearTimeout;
  let nextId = 1;
  const timers = new Map<number, { run: () => void; cleared: boolean }>();
  const scheduled: number[] = [];
  const cleared: number[] = [];
  const delays: number[] = [];

  globalThis.setTimeout = ((handler: TimerHandler, timeout?: number, ...args: unknown[]) => {
    if (timeout === COPY_FEEDBACK_MS) {
      const id = nextId++;
      delays.push(timeout);
      timers.set(id, {
        cleared: false,
        run: () => {
          if (typeof handler === "function") handler(...args);
        },
      });
      scheduled.push(id);
      return id as unknown as ReturnType<typeof setTimeout>;
    }
    return realSetTimeout(handler, timeout, ...args);
  }) as typeof setTimeout;

  globalThis.clearTimeout = ((id?: ReturnType<typeof setTimeout>) => {
    if (typeof id === "number" && timers.has(id)) {
      timers.get(id)!.cleared = true;
      cleared.push(id);
      return;
    }
    realClearTimeout(id as Parameters<typeof realClearTimeout>[0]);
  }) as typeof clearTimeout;

  return {
    scheduled,
    cleared,
    delays,
    advance(id: number) {
      const timer = timers.get(id);
      if (!timer || timer.cleared) return;
      timer.cleared = true;
      timer.run();
    },
    restore() {
      globalThis.setTimeout = realSetTimeout;
      globalThis.clearTimeout = realClearTimeout;
    },
  };
}
