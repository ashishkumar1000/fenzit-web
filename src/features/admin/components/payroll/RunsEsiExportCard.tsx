import { useId, useRef, useState } from "react";
import { CheckCircle2, Download, TriangleAlert, X } from "lucide-react";
import { ApiError } from "../../../../services/api";
import { readSession } from "../../../../services/session";
import { toastIfSessionEnded } from "../../../../components/ui/toastStore";
import { messageForError } from "../../../../utils/errorMessages";
import { fmtMonthHead } from "../../payrollFormat";
import type { PayrollRunView } from "../../payrollRunApi";
import { downloadEsiMcExport } from "../../esiMcExportApi";
import { RunsNoticeArt } from "./RunsNoticeArt";
import styles from "./RunsEsiExportCard.module.css";

type ExportState =
  | { kind: "idle" }
  | { kind: "working" }
  | { kind: "done"; rows: number | null; warnings: string[] }
  | { kind: "error"; message: string };

/** Why the button cannot run yet, in the owner's words — null when it can. */
function blockedReason(
  run: PayrollRunView | null,
  runStale: boolean,
  viewingOther: boolean,
): string | null {
  if (run === null) {
    return viewingOther
      ? "This month has no salary calculation to export."
      : "Calculate salary for this month first.";
  }
  if (runStale) {
    return "The salary calculation may have stopped. Calculate salary again before downloading.";
  }
  if (run.status === "queued" || run.status === "running") {
    return "The salary calculation is still running. Download the file once it finishes.";
  }
  if (run.status === "completed" && run.summary?.status === "no_employees") {
    return "This month's calculation had no employees.";
  }
  if (run.status === "failed") {
    return "The salary calculation did not finish. Calculate salary again first.";
  }
  return null;
}

/** The plain-English error the story pins for 404 and 422; everything else
 *  rides the shared map (session, permission, network). */
function errorMessage(error: unknown): string {
  if (error instanceof ApiError && error.status === 404) {
    return "Calculate salary for this month first.";
  }
  if (error instanceof ApiError && error.status === 422) {
    return "No employee is covered by ESI this month, or the month is not valid.";
  }
  // A 200 that was not the sheet (a proxy interstitial) has no BE code; the
  // generic map would only say "Something went wrong".
  if (error instanceof ApiError && error.status === 200) {
    return "We could not download the ESI file. Please try again.";
  }
  return messageForError(error);
}

/** Saves the blob through the browser's download, then frees the object URL
 *  a moment later (Safari may still be reading it) — same as ReportExportCard.
 *  Returns false when the browser refused the hand-off before the click. */
function saveBlob(blob: Blob, filename: string): boolean {
  try {
    const objectUrl = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = objectUrl;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    return true;
  } catch {
    return false;
  }
}

/**
 * The ESI monthly-contribution file, downloaded from the Runs tab after a
 * calculation. The result (row count plus every person the BE left out) is an
 * inline notice that stays until the owner dismisses it or exports again —
 * never a toast, because who was left out must be read before filing.
 */
export function RunsEsiExportCard({
  month,
  run,
  runStale,
  viewingOther,
}: {
  month: string;
  run: PayrollRunView | null;
  /** The run is past the stale window — the panel offers a re-run. */
  runStale: boolean;
  /** `?month=` opened a past month; its run form is not offered here. */
  viewingOther: boolean;
}) {
  const titleId = useId();
  const [state, setState] = useState<ExportState>({ kind: "idle" });
  // A ref, not the state, is the double-click gate: two clicks in one tick
  // both read the old state before React re-renders.
  const inFlight = useRef(false);
  const blocked = blockedReason(run, runStale, viewingOther);
  const working = state.kind === "working";

  const download = async (): Promise<void> => {
    if (inFlight.current || blocked !== null) return;
    const token = readSession()?.token ?? "";
    // A cleared session mid-page must not reach the wire as `Bearer `.
    if (token === "") {
      setState({ kind: "error", message: "Your session has expired. Please sign in again." });
      return;
    }
    inFlight.current = true;
    setState({ kind: "working" });
    try {
      const file = await downloadEsiMcExport(token, month);
      if (!saveBlob(file.blob, file.filename)) {
        setState({
          kind: "error",
          message: "Your browser did not save the file. Try the download again.",
        });
        return;
      }
      setState({ kind: "done", rows: file.rows, warnings: file.warnings });
    } catch (error) {
      toastIfSessionEnded(error);
      setState({ kind: "error", message: errorMessage(error) });
    } finally {
      inFlight.current = false;
    }
  };

  const savedLine =
    state.kind === "done"
      ? state.rows === null
        ? "ESI file saved."
        : `ESI file saved: ${state.rows} ${state.rows === 1 ? "employee" : "employees"}.`
      : "";

  return (
    <section className={styles.card} aria-labelledby={titleId}>
      <div className={styles.head}>
        <div className={styles.body}>
          <h2 id={titleId} className={styles.panelTitle}>
            ESI monthly return
          </h2>
          <p className={styles.panelLede}>
            Download the ESI monthly contribution file for {fmtMonthHead(month)} once the
            calculation finishes.
          </p>
        </div>
        <RunsNoticeArt kind="esi" />
        <button
          type="button"
          className={styles.button}
          onClick={() => void download()}
          disabled={blocked !== null || working}
          aria-busy={working ? true : undefined}
        >
          <Download size={16} aria-hidden="true" />
          {working ? "Preparing…" : "Download ESI file"}
        </button>
      </div>
      {blocked !== null && state.kind !== "error" ? (
        <p className={styles.hint} role="status">
          {blocked}
        </p>
      ) : null}
      {state.kind === "error" ? (
        <p className={styles.error} role="alert">
          {state.message}
        </p>
      ) : null}
      {/* One persistent polite region: the empty container exists before the
          export, so a screen reader announces the result when it lands. */}
      <div
        className={styles.notice}
        data-show={state.kind === "done"}
        data-warning={state.kind === "done" && state.warnings.length > 0}
        role="status"
      >
        {state.kind === "done" ? (
          <>
            <span className={styles.noticeIcon} aria-hidden="true">
              {state.warnings.length > 0 ? <TriangleAlert size={18} /> : <CheckCircle2 size={18} />}
            </span>
            <div className={styles.noticeText}>
              <p className={styles.saved}>{savedLine}</p>
              {state.warnings.length > 0 ? (
                <ul className={styles.warnings}>
                  {state.warnings.map((warning, index) => (
                    <li key={`${index}-${warning}`}>{warning}</li>
                  ))}
                </ul>
              ) : null}
            </div>
            <button
              type="button"
              className={styles.dismiss}
              onClick={() => setState({ kind: "idle" })}
              aria-label="Dismiss ESI file result"
            >
              <X size={16} aria-hidden="true" />
            </button>
          </>
        ) : null}
      </div>
    </section>
  );
}
