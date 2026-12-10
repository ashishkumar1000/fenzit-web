import { useRef, useState } from "react";
import { ApiError } from "../../../../services/api";
import { readSession } from "../../../../services/session";
import { messageForError } from "../../../../utils/errorMessages";
import { DownloadIcon } from "../../../../components/ui/consoleIcons";
import { Spinner } from "../../../../components/ui/Spinner";
import { downloadSalaryExport } from "../../salaryExportApi";
import styles from "./RunsExportButton.module.css";

/**
 * The month card's quiet "Download Excel" action: one button, the browser's
 * own download, and an inline line when the file could not be made — never a
 * toast, because the button sits in the card header where the owner is
 * looking. It shows only for a completed run, and works for locked and past
 * months too: their data is final, which is exactly what gets reviewed.
 */

/** The plain-English failure; a 200 that was not the sheet has no BE code. */
function errorMessage(error: unknown): string {
  if (error instanceof ApiError && error.status === 404) {
    return "This month has no payslips yet. Calculate salary first.";
  }
  if (error instanceof ApiError && error.status === 422) {
    return "We could not build the file for this month. Please try again.";
  }
  if (error instanceof ApiError && error.status === 200) {
    return "We could not download the salary file. Please try again.";
  }
  return messageForError(error);
}

/** Saves the blob through the browser's download, then frees the object URL
 *  a moment later (Safari may still be reading it) — same as the ESIC card. */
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

export function RunsExportButton({ month }: { month: string }) {
  const [state, setState] = useState<"idle" | "working" | "error">("idle");
  const [error, setError] = useState<string | null>(null);
  // A ref, not the state, is the double-click gate: two clicks in one tick
  // both read the old state before React re-renders.
  const inFlight = useRef(false);
  const working = state === "working";

  const download = async (): Promise<void> => {
    if (inFlight.current) return;
    const token = readSession()?.token ?? "";
    // A cleared session mid-page must not reach the wire as `Bearer `.
    if (token === "") {
      setState("error");
      setError("Your session has expired. Please sign in again.");
      return;
    }
    inFlight.current = true;
    setState("working");
    setError(null);
    try {
      const file = await downloadSalaryExport(token, month);
      if (!saveBlob(file.blob, file.filename)) {
        setState("error");
        setError("Your browser blocked the download. Please try again.");
        return;
      }
      setState("idle");
    } catch (failure) {
      setState("error");
      setError(errorMessage(failure));
    } finally {
      inFlight.current = false;
    }
  };

  return (
    <span className={styles.wrap}>
      <button
        type="button"
        className={styles.button}
        disabled={working}
        aria-busy={working ? true : undefined}
        onClick={() => void download()}
      >
        {working ? <Spinner size={14} /> : <DownloadIcon size={14} strokeWidth={2} />}
        {working ? "Preparing…" : "Download Excel"}
      </button>
      {error !== null ? (
        <p className={styles.error} role="alert">
          {error}
        </p>
      ) : null}
    </span>
  );
}
