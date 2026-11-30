import { useState } from "react";
import { FILE_TIMEOUT_MS } from "../../services/api";
import { readSession } from "../../services/session";
import {
  fetchReportStatus,
  requestReport,
  retryReport,
  type ReportHistoryRow,
  type ReportTypeChoice,
  type RosterPerson,
} from "./jobExportApi";
import { ReportHistoryList } from "./ReportHistoryList";
import { Dropdown } from "./components/Dropdown";
import { toastIfSessionEnded } from "../../components/ui/toastStore";
import { messageForError } from "../../utils/errorMessages";
import { istShifted, istToday } from "./format";
import type { Slice } from "./slice";
import styles from "./ReportExportCard.module.css";

type ExportState =
  | { kind: "idle" }
  | { kind: "working" }
  | { kind: "ready"; url: string; saved: boolean }
  | { kind: "error"; message: string };

/** How long the generation may take. Both a poll count and a wall-clock
 *  deadline: each status read can itself take the full API timeout, so the
 *  attempt count alone could hold "Preparing…" for many minutes. A PDF for a
 *  month of jobs lands well inside this; beyond it the user is told to try
 *  again rather than left waiting. */
const MAX_POLLS = 20;
const POLL_MS = 2000;
const MAX_WAIT_MS = 180_000;

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Shown whenever the file did not reach the device, whatever stopped it. */
const SAVE_FAILED = "Your browser did not save the file. Try the download again.";

/** Saves the PDF to the device through the browser's download. Returns false
 *  when nothing was handed to the browser, so the card never claims a download
 *  that did not happen. It never opens a tab itself: a popup opened after an
 *  awaited fetch has lost the user's gesture, and a refused cross-origin read
 *  is still reachable through the card's own link. */
async function downloadLocally(url: string, filename: string): Promise<boolean> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(FILE_TIMEOUT_MS) });
    if (!res.ok) return false;
    const blob = await res.blob();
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
  }
}

const DEFAULT_FILENAME = "fenzit-report.pdf";

/** One report card: pick the date window (and, for the job report, the
 *  employee) and generate; anything already generated sits in the history
 *  below to re-download, newest first. The page picks the report type —
 *  the Jobs tab carries the job report, the Attendance tab the attendance
 *  one — so each card speaks only its own type. */
export function ReportExportCard({
  reportType,
  history,
  employees,
  onRetryHistory,
}: {
  reportType: ReportTypeChoice;
  history: Slice<ReportHistoryRow[]>;
  /** The active roster for the employee dropdown; absent on the attendance
   *  card (that report scopes by office, and all offices is the default). */
  employees?: Slice<RosterPerson[]>;
  onRetryHistory: () => void;
}) {
  const [startDate, setStartDate] = useState(() => istShifted(-29));
  const [endDate, setEndDate] = useState(() => istToday());
  /** "" = every employee; otherwise one employee's id (the dropdown). */
  const [employeeId, setEmployeeId] = useState("");
  const [state, setState] = useState<ExportState>({ kind: "idle" });
  const [busyId, setBusyId] = useState<string | null>(null);
  const [busyKind, setBusyKind] = useState<"download" | "retry" | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // The backend's own limit, checked before a wasted round trip.
  const datesInverted = startDate > endDate;
  // A cleared date input must not reach the wire as an empty string.
  const datesMissing = startDate === "" || endDate === "";

  /** Polls one request id to its terminal state — shared by a fresh generate
   *  and a retry of a failed row, so both speak the same statuses. */
  const awaitReady = async (
    id: string,
  ): Promise<{ ok: true; url: string; filename: string } | { ok: false; slow: boolean }> => {
    const deadline = Date.now() + MAX_WAIT_MS;
    for (let attempt = 0; attempt < MAX_POLLS && Date.now() < deadline; attempt += 1) {
      await wait(POLL_MS);
      let status;
      try {
        status = await fetchReportStatus(id);
      } catch {
        // One failed poll is a network blip, not a failed report — keep
        // polling; a report that never finishes still hits the attempt cap.
        continue;
      }
      // The wire status is the DB's: queued → generating → ready|failed.
      if (status.status === "ready" && status.file?.url) {
        return {
          ok: true,
          url: status.file.url,
          filename: status.file.filename ?? DEFAULT_FILENAME,
        };
      }
      if (status.status === "failed") {
        return { ok: false, slow: false };
      }
    }
    return { ok: false, slow: true };
  };

  const generate = async (): Promise<void> => {
    setState({ kind: "working" });
    setActionError(null);
    try {
      const id = await requestReport(reportType, {
        startDate,
        endDate,
        technicianIds: employeeId === "" ? [] : [employeeId],
      });
      const file = await awaitReady(id);
      if (!file.ok) {
        setState({
          kind: "error",
          message: file.slow
            ? "This report is taking longer than expected. Please try again in a minute."
            : "We could not create the report. Please try again.",
        });
        return;
      }
      const saved = await downloadLocally(file.url, file.filename);
      setState({ kind: "ready", url: file.url, saved });
      onRetryHistory();
    } catch (error) {
      // A dead session, a refused window, a network drop — each speaks for
      // itself, instead of every failure reading as a build problem. The
      // inline line stays; a 401 also toasts, because it alone can end the
      // sign-in the user is mid-way through (§4.8).
      toastIfSessionEnded(error);
      setState({ kind: "error", message: messageForError(error) });
    }
  };

  const download = async (row: ReportHistoryRow): Promise<void> => {
    setBusyId(row.id);
    setBusyKind("download");
    setActionError(null);
    try {
      const status = await fetchReportStatus(row.id);
      if (status.status === "ready" && status.file?.url) {
        const saved = await downloadLocally(
          status.file.url,
          status.file.filename ?? DEFAULT_FILENAME,
        );
        if (!saved) {
          setActionError(SAVE_FAILED);
        }
      } else {
        setActionError("This report is not ready to download. Please create a new report.");
      }
    } catch (error) {
      toastIfSessionEnded(error);
      setActionError(messageForError(error));
    } finally {
      setBusyId(null);
      setBusyKind(null);
    }
  };

  /** A failed row regenerates in place (the same history row), then its own
   *  download runs — the row flips to ready without leaving the list. */
  const retry = async (row: ReportHistoryRow): Promise<void> => {
    setBusyId(row.id);
    setBusyKind("retry");
    setActionError(null);
    try {
      await retryReport(readSession()?.token ?? "", row.id);
      // The backend re-queued the row the moment the retry was accepted —
      // refresh now, so the row stops reading "failed" while it builds.
      onRetryHistory();
      const file = await awaitReady(row.id);
      if (!file.ok) {
        setActionError(
          file.slow
            ? "Your report is still being prepared. Please wait a minute and try again."
            : "We could not create the report. Please try again.",
        );
      } else {
        const saved = await downloadLocally(file.url, file.filename);
        if (!saved) {
          setActionError(SAVE_FAILED);
        }
        onRetryHistory();
      }
    } catch (error) {
      toastIfSessionEnded(error);
      setActionError(messageForError(error));
    } finally {
      setBusyId(null);
      setBusyKind(null);
    }
  };

  const jobReport = reportType === "technician_job_activity";

  return (
    <div>
      <div className={styles.pickers}>
        <label className={styles.field}>
          <span className={styles.fieldLabel}>From Date</span>
          <input
            type="date"
            className={styles.control}
            value={startDate}
            max={endDate}
            onChange={(e) => setStartDate(e.target.value)}
          />
        </label>
        <label className={styles.field}>
          <span className={styles.fieldLabel}>To Date</span>
          <input
            type="date"
            className={styles.control}
            value={endDate}
            min={startDate}
            onChange={(e) => setEndDate(e.target.value)}
          />
        </label>
        {jobReport ? (
          employees?.ok ? (
            <Dropdown
              label="Employee"
              value={employeeId}
              onChange={setEmployeeId}
              noMatchText={(query) => `No employee found for “${query}”.`}
              options={[
                { value: "", label: "All Employees" },
                ...employees.data.map((person) => ({
                  value: person.id,
                  label: person.name,
                  meta: [person.phone, person.employeeCode]
                    .filter((part) => part !== "")
                    .join(" · "),
                })),
              ]}
            />
          ) : (
            // A vanished control reads as "narrowing is gone forever" — say
            // what the report does instead, and that it still generates.
            <p className={styles.alert} role="alert">
              We could not load the employee list. The report will include all employees.{" "}
              <button type="button" className={styles.retry} onClick={onRetryHistory}>
                Try Again
              </button>
            </p>
          )
        ) : null}
        {/* CAP-6: the button stays mounted through a generate — it goes
            pending (label swap, disabled, aria-busy) instead of vanishing,
            so the layout never jumps while the report builds. */}
        <button
          type="button"
          className={styles.button}
          onClick={() => void generate()}
          disabled={datesInverted || datesMissing || state.kind === "working"}
          aria-busy={state.kind === "working" ? true : undefined}
        >
          {state.kind === "working" ? "Preparing…" : "Download Report"}
        </button>
      </div>
      {datesInverted ? (
        <p className={styles.alert} role="alert">
          Start date cannot be after the end date.
        </p>
      ) : null}
      {datesMissing ? (
        <p className={styles.alert} role="alert">
          Please select both start and end dates to download the report.
        </p>
      ) : null}

      {state.kind === "working" ? (
        <p className={styles.line} role="status">
          Preparing your report. This may take a few seconds…
        </p>
      ) : null}
      {state.kind === "ready" ? (
        <p className={styles.line} role="status">
          {state.saved ? "Report downloaded successfully." : SAVE_FAILED}{" "}
          <a className={styles.link} href={state.url} target="_blank" rel="noreferrer">
            Download Again
          </a>
        </p>
      ) : null}
      {state.kind === "error" ? (
        <p className={styles.alert} role="alert">
          {state.message}
        </p>
      ) : null}
      {state.kind === "idle" ? (
        <p className={styles.hint}>
          {jobReport
            ? "A PDF showing the work done by the selected employees during the selected dates."
            : "A PDF showing attendance for all offices during the selected dates."}
        </p>
      ) : null}

      <ReportHistoryList
        history={history}
        reportType={reportType}
        busyId={busyId}
        busyKind={busyKind}
        error={actionError}
        onDownload={(row) => void download(row)}
        onRetry={(row) => void retry(row)}
        onRetryHistory={onRetryHistory}
      />
    </div>
  );
}
