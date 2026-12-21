// eslint-disable-next-line @typescript-eslint/no-restricted-imports -- unmount lifecycle only (abort polling); no data fetching here
import { useEffect, useId, useRef, useState } from "react";
import { ApiError } from "../../services/api";
import { readSession } from "../../services/session";
import {
  fetchReportStatus,
  requestReport,
  retryReport,
  type ReportHistoryRow,
  type ReportOfficeOption,
  type ReportTypeChoice,
  type RosterPerson,
} from "./jobExportApi";
import { ReportHistoryList } from "./ReportHistoryList";
import { AttendanceReportScopeFields } from "./AttendanceReportScopeFields";
import { Dropdown } from "./components/Dropdown";
import { toastIfSessionEnded } from "../../components/ui/toastStore";
import { messageForError, messageForErrorCode } from "../../utils/errorMessages";
import { istShifted, istToday } from "./format";
import { DEFAULT_FILENAME, SAVE_FAILED, downloadLocally, wait } from "./reportExportFile";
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
/** Backend report-range cap, inclusive. */
const MAX_RANGE_DAYS = 92;

/** One report card: pick the date window (and, for the job report, the
 *  employee) and generate; anything already generated sits in the history
 *  below to re-download, newest first. The page picks the report type —
 *  the Jobs tab carries the job report, the Attendance tab the attendance
 *  one — so each card speaks only its own type. */
export function ReportExportCard({
  reportType,
  history,
  employees,
  offices,
  attendanceEmployees,
  onRetryHistory,
}: {
  reportType: ReportTypeChoice;
  history: Slice<ReportHistoryRow[]>;
  /** The active employee roster for the job report's dropdown. */
  employees?: Slice<RosterPerson[]>;
  /** Attendance report scope options (all offices / all enrolled employees
   *  are the empty-selection defaults). Absent on the job report card. */
  offices?: Slice<ReportOfficeOption[]>;
  attendanceEmployees?: Slice<RosterPerson[]>;
  onRetryHistory: () => void;
}) {
  const [startDate, setStartDate] = useState(() => istShifted(-29));
  const [endDate, setEndDate] = useState(() => istToday());
  /** "" = every employee; otherwise one employee's id (the job dropdown). */
  const [employeeId, setEmployeeId] = useState("");
  const [selectedOffices, setSelectedOffices] = useState<string[]>([]);
  const [selectedAttendanceEmployees, setSelectedAttendanceEmployees] = useState<string[]>([]);
  // Drop cached selections when the source slices arrive anew, so an id
  // hidden during a failed refresh cannot silently return later.
  const [shownEmployees, setShownEmployees] = useState(employees);
  if (shownEmployees !== employees) {
    setShownEmployees(employees);
    setEmployeeId("");
  }
  const [shownOffices, setShownOffices] = useState(offices);
  if (shownOffices !== offices) {
    setShownOffices(offices);
    setSelectedOffices([]);
  }
  const [shownAttendanceEmployees, setShownAttendanceEmployees] = useState(attendanceEmployees);
  if (shownAttendanceEmployees !== attendanceEmployees) {
    setShownAttendanceEmployees(attendanceEmployees);
    setSelectedAttendanceEmployees([]);
  }
  const [state, setState] = useState<ExportState>({ kind: "idle" });
  const [busyId, setBusyId] = useState<string | null>(null);
  const [busyKind, setBusyKind] = useState<"download" | "retry" | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const dateErrorId = useId();
  const mountedRef = useRef(true);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      abortRef.current?.abort();
      abortRef.current = null;
    };
  }, []);

  /** Starts one card operation, or null when another is still active. The
   *  active controller is also the ownership token its finally clears. */
  const beginOperation = (): AbortController | null => {
    if (abortRef.current !== null) return null;
    const controller = new AbortController();
    abortRef.current = controller;
    return controller;
  };

  const finishOperation = (controller: AbortController): void => {
    if (abortRef.current === controller) abortRef.current = null;
  };

  const today = istToday();
  // A cleared date input must not reach the wire as an empty string.
  const datesMissing = startDate === "" || endDate === "";
  const datesInverted = !datesMissing && startDate > endDate;
  const endInFuture = !datesMissing && endDate > today;
  const inclusiveDays = datesMissing
    ? 0
    : Math.floor((Date.parse(endDate) - Date.parse(startDate)) / 86_400_000) + 1;
  const rangeTooLong = !datesMissing && !datesInverted && inclusiveDays > MAX_RANGE_DAYS;
  const dateError = datesMissing
    ? "Please select both start and end dates to download the report."
    : datesInverted
      ? "Start date cannot be after the end date."
      : endInFuture
        ? "The end date cannot be after today."
        : rangeTooLong
          ? `A report can cover up to ${MAX_RANGE_DAYS} days at a time. Choose a shorter range.`
          : null;
  const jobReport = reportType === "technician_job_activity";
  const rosterReady = jobReport && employees?.ok === true;
  const selectedEmployee =
    rosterReady && employees?.ok && employees.data.some((person) => person.id === employeeId)
      ? employeeId
      : "";
  const officeOptions = offices?.ok ? offices.data : [];
  const selectedOfficeIds = selectedOffices.filter((id) =>
    officeOptions.some((office) => office.id === id),
  );
  const attendanceEmployeeOptions = attendanceEmployees?.ok ? attendanceEmployees.data : [];
  const selectedAttendanceEmployeeIds = selectedAttendanceEmployees.filter((id) =>
    attendanceEmployeeOptions.some((person) => person.id === id),
  );
  const attendanceScopeHint = `A PDF showing attendance for ${
    selectedOfficeIds.length === 0 ? "all offices" : "the selected offices"
  } and ${
    selectedAttendanceEmployeeIds.length === 0 ? "all employees" : "the selected employees"
  } during the selected dates.`;

  /** Polls one request id to its terminal state — shared by a fresh generate
   *  and a retry of a failed row, so both speak the same statuses. */
  const awaitReady = async (
    id: string,
    signal: AbortSignal,
  ): Promise<
    | { ok: true; url: string; filename: string }
    | { ok: false; slow: boolean; failureCode?: string | null }
  > => {
    const deadline = Date.now() + MAX_WAIT_MS;
    for (let attempt = 0; attempt < MAX_POLLS && Date.now() < deadline; attempt += 1) {
      if (signal.aborted) return { ok: false, slow: false };
      await wait(POLL_MS, signal);
      if (signal.aborted) return { ok: false, slow: false };
      let status;
      try {
        status = await fetchReportStatus(id, signal);
      } catch (error) {
        if (signal.aborted) return { ok: false, slow: false };
        // One failed network poll is a blip, not a failed report — keep
        // polling. Timeout (408) and rate-limit (429) are transient too; other
        // 4xx (dead session, missing report) are terminal and must speak for
        // themselves instead of masquerading as "taking too long".
        if (error instanceof ApiError && (error.status === 408 || error.status === 429)) {
          continue;
        }
        if (error instanceof ApiError && error.status >= 400 && error.status < 500) {
          throw error;
        }
        continue;
      }
      if (signal.aborted) return { ok: false, slow: false };
      // The wire status is the DB's: queued → generating → ready|failed.
      if (status.status === "ready" && status.file?.url) {
        return {
          ok: true,
          url: status.file.url,
          filename: status.file.filename ?? DEFAULT_FILENAME,
        };
      }
      if (status.status === "failed") {
        return { ok: false, slow: false, failureCode: status.error?.code ?? null };
      }
    }
    return { ok: false, slow: true };
  };

  const generate = async (): Promise<void> => {
    if (dateError !== null || state.kind === "working" || busyId !== null) return;
    const controller = beginOperation();
    if (controller === null) return;
    const signal = controller.signal;
    setState({ kind: "working" });
    setActionError(null);
    try {
      const id = await requestReport(
        reportType,
        {
          startDate,
          endDate,
          technicianIds: jobReport
            ? selectedEmployee === ""
              ? []
              : [selectedEmployee]
            : selectedAttendanceEmployeeIds,
          ...(jobReport ? {} : { officeIds: selectedOfficeIds }),
        },
        signal,
      );
      const file = await awaitReady(id, signal);
      if (!mountedRef.current || signal.aborted) return;
      if (!file.ok) {
        setState({
          kind: "error",
          message: file.slow
            ? "This report is taking longer than expected. Please try again in a minute."
            : (messageForErrorCode(file.failureCode) ??
              "We could not create the report. Please try again."),
        });
        return;
      }
      const saved = await downloadLocally(file.url, file.filename, signal);
      if (!mountedRef.current || signal.aborted) return;
      setState({ kind: "ready", url: file.url, saved });
      onRetryHistory();
    } catch (error) {
      if (!mountedRef.current || signal.aborted) return;
      // A dead session, a refused window, a network drop — each speaks for
      // itself, instead of every failure reading as a build problem. The
      // inline line stays; a 401 also toasts, because it alone can end the
      // sign-in the user is mid-way through (§4.8).
      toastIfSessionEnded(error);
      setState({
        kind: "error",
        message:
          error instanceof ApiError && error.errorCode === "VALIDATION_ERROR"
            ? "Check the selected dates and scope, then try again."
            : messageForError(error),
      });
    } finally {
      finishOperation(controller);
    }
  };

  const download = async (row: ReportHistoryRow): Promise<void> => {
    if (state.kind === "working" || busyId !== null) return;
    const controller = beginOperation();
    if (controller === null) return;
    const signal = controller.signal;
    setBusyId(row.id);
    setBusyKind("download");
    setActionError(null);
    try {
      const status = await fetchReportStatus(row.id, signal);
      if (signal.aborted || !mountedRef.current) return;
      if (status.status === "ready" && status.file?.url) {
        const saved = await downloadLocally(
          status.file.url,
          status.file.filename ?? DEFAULT_FILENAME,
          signal,
        );
        if (signal.aborted || !mountedRef.current) return;
        if (!saved) {
          setActionError(SAVE_FAILED);
        }
      } else {
        setActionError("This report is not ready to download. Please create a new report.");
      }
    } catch (error) {
      if (!mountedRef.current || signal.aborted) return;
      toastIfSessionEnded(error);
      setActionError(messageForError(error));
    } finally {
      if (mountedRef.current) {
        setBusyId(null);
        setBusyKind(null);
      }
      finishOperation(controller);
    }
  };

  /** A failed row regenerates in place (the same history row), then its own
   *  download runs — the row flips to ready without leaving the list. */
  const retry = async (row: ReportHistoryRow): Promise<void> => {
    if (state.kind === "working" || busyId !== null) return;
    const controller = beginOperation();
    if (controller === null) return;
    const signal = controller.signal;
    setBusyId(row.id);
    setBusyKind("retry");
    setActionError(null);
    try {
      await retryReport(readSession()?.token ?? "", row.id, signal);
      if (signal.aborted || !mountedRef.current) return;
      // The backend re-queued the row the moment the retry was accepted —
      // refresh now, so the row stops reading "failed" while it builds.
      onRetryHistory();
      const file = await awaitReady(row.id, signal);
      if (!mountedRef.current || signal.aborted) return;
      if (!file.ok) {
        setActionError(
          file.slow
            ? "Your report is still being prepared. Please wait a minute and try again."
            : (messageForErrorCode(file.failureCode) ??
                "We could not create the report. Please try again."),
        );
      } else {
        const saved = await downloadLocally(file.url, file.filename, signal);
        if (!mountedRef.current || signal.aborted) return;
        if (!saved) {
          setActionError(SAVE_FAILED);
        }
        onRetryHistory();
      }
    } catch (error) {
      if (!mountedRef.current || signal.aborted) return;
      toastIfSessionEnded(error);
      setActionError(messageForError(error));
    } finally {
      if (mountedRef.current) {
        setBusyId(null);
        setBusyKind(null);
      }
      finishOperation(controller);
    }
  };

  const generateDisabled = dateError !== null || state.kind === "working" || busyId !== null;

  return (
    <div>
      <div className={styles.pickers}>
        <label className={styles.field}>
          <span className={styles.fieldLabel}>From Date</span>
          <input
            type="date"
            className={styles.control}
            value={startDate}
            max={endDate !== "" && endDate < today ? endDate : today}
            aria-invalid={dateError !== null || undefined}
            aria-describedby={dateError !== null ? dateErrorId : undefined}
            onChange={(e) => setStartDate(e.target.value)}
          />
        </label>
        <label className={styles.field}>
          <span className={styles.fieldLabel}>To Date</span>
          <input
            type="date"
            className={styles.control}
            value={endDate}
            min={startDate !== "" ? startDate : undefined}
            max={today}
            aria-invalid={dateError !== null || undefined}
            aria-describedby={dateError !== null ? dateErrorId : undefined}
            onChange={(e) => setEndDate(e.target.value)}
          />
        </label>
        {!jobReport ? (
          <AttendanceReportScopeFields
            offices={offices}
            attendanceEmployees={attendanceEmployees}
            selectedOfficeIds={selectedOfficeIds}
            selectedAttendanceEmployeeIds={selectedAttendanceEmployeeIds}
            onOfficesChange={setSelectedOffices}
            onEmployeesChange={setSelectedAttendanceEmployees}
            onRetryHistory={onRetryHistory}
          />
        ) : null}
        {jobReport ? (
          employees?.ok ? (
            <Dropdown
              label="Employee"
              value={selectedEmployee}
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
          disabled={generateDisabled}
          aria-busy={state.kind === "working" ? true : undefined}
        >
          {state.kind === "working" ? "Preparing…" : "Download Report"}
        </button>
      </div>
      {dateError !== null ? (
        <p id={dateErrorId} className={styles.alert} role="alert">
          {dateError}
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
            : attendanceScopeHint}
        </p>
      ) : null}

      <ReportHistoryList
        history={history}
        reportType={reportType}
        busyId={busyId}
        busyKind={busyKind}
        actionsDisabled={state.kind === "working"}
        error={actionError}
        onDownload={(row) => void download(row)}
        onRetry={(row) => void retry(row)}
        onRetryHistory={onRetryHistory}
      />
    </div>
  );
}
