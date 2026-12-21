import { FILE_TIMEOUT_MS } from "../../services/api";

/** Shown whenever the file did not reach the device, whatever stopped it. */
export const SAVE_FAILED = "Your browser did not save the file. Try the download again.";
export const DEFAULT_FILENAME = "fenzit-report.pdf";

export function wait(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const onAbort = () => {
      clearTimeout(timer);
      resolve();
    };
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    signal.addEventListener("abort", onAbort, { once: true });
  });
}

/** Saves the PDF to the device through the browser's download. Returns false
 *  when nothing was handed to the browser, so the card never claims a download
 *  that did not happen. It never opens a tab itself: a popup opened after an
 *  awaited fetch has lost the user's gesture, and a refused cross-origin read
 *  is still reachable through the card's own link. */
export async function downloadLocally(
  url: string,
  filename: string,
  signal?: AbortSignal,
): Promise<boolean> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FILE_TIMEOUT_MS);
  const onAbort = () => controller.abort();
  signal?.addEventListener("abort", onAbort, { once: true });
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok || signal?.aborted) return false;
    const blob = await res.blob();
    if (signal?.aborted) return false;
    const anchor = document.createElement("a");
    const objectUrl = URL.createObjectURL(blob);
    anchor.href = objectUrl;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    return true;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", onAbort);
  }
}
