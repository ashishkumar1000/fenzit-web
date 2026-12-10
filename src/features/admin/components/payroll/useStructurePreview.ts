// One effect here: the debounced price of a draft the owner is typing. It is
// not a page read — the draft exists only in this component's state until it
// is saved, so there is no loader to answer it. Every other read on this tab
// still comes from a loader.
// eslint-disable-next-line @typescript-eslint/no-restricted-imports -- a draft lookup, not page data
import { useEffect, useRef, useState } from "react";
import { previewStructure } from "../../payrollApi";
import type { SalaryStructurePreviewView } from "../../payrollViews";
import { readSession } from "../../../../services/session";

/**
 * The monthly gross a draft's lines would pay, answered by the BE's own
 * evaluator and re-asked as the owner types. The browser never derives the
 * figure: a percentage line's rupees come from the answer, and a failure is
 * shown as "not worked out yet" rather than a guessed number.
 *
 * `linesJson` is exactly the string the save carries, and `null` means the
 * draft is unfinished — the same condition that disables Save, so no request
 * goes out for a structure the BE would refuse outright.
 */

/** Long enough that typing an amount is one request, short enough that the
 *  figure still feels like it follows the field. */
export const PREVIEW_DEBOUNCE_MS = 400;

export type StructurePreview =
  | { status: "blocked" }
  | { status: "loading" }
  | { status: "ready"; view: SalaryStructurePreviewView }
  | { status: "failed" };

export function useStructurePreview(userId: string, linesJson: string | null): StructurePreview {
  /** The answer, kept next to the draft it prices. A figure is only ever
   *  shown for the exact lines it was worked out from, so a late answer can
   *  never stand in for a newer draft. */
  const [answer, setAnswer] = useState<{ draft: string; view: SalaryStructurePreviewView } | null>(
    null,
  );
  const [failedDraft, setFailedDraft] = useState<string | null>(null);
  /** The newest request's number: an answer that is not this one is dropped. */
  const newest = useRef(0);

  useEffect(() => {
    // Nothing to price: Save is blocked and its own reason is on screen.
    if (linesJson === null) {
      newest.current += 1;
      return;
    }
    // Aborted on the next keystroke, so an answer the owner has already
    // overtaken does not even finish reading its body.
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      const request = (newest.current += 1);
      const token = readSession()?.token ?? "";
      if (token === "") {
        // The session died mid-draft; Save will say the same thing.
        setFailedDraft(linesJson);
        return;
      }
      void previewStructure(token, userId, JSON.parse(linesJson), controller.signal)
        .then((view) => {
          if (request !== newest.current) return;
          setAnswer({ draft: linesJson, view });
        })
        .catch(() => {
          if (request !== newest.current) return;
          setFailedDraft(linesJson);
        });
    }, PREVIEW_DEBOUNCE_MS);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [userId, linesJson]);

  if (linesJson === null) return { status: "blocked" };
  if (answer !== null && answer.draft === linesJson) return { status: "ready", view: answer.view };
  if (failedDraft === linesJson) return { status: "failed" };
  return { status: "loading" };
}
