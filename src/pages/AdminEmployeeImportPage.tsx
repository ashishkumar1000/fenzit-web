import { useRef, useState } from "react";
import { useBlocker, useLoaderData, useNavigate } from "react-router";
import type { employeeImportLoader } from "../features/admin/employeeImport/loaders";
import { commitImport, type InviteMode } from "../features/admin/employeeImport/employeeImportApi";
import { useEmployeeImport } from "../features/admin/employeeImport/useEmployeeImport";
import { useImportFileActions } from "../features/admin/employeeImport/useImportFileActions";
import { visibleRows } from "../features/admin/employeeImport/importReducer";
import { ReviewTable } from "../features/admin/employeeImport/ReviewTable";
import { ReviewPager } from "../features/admin/employeeImport/ReviewPager";
import { ImportUploadStep } from "../features/admin/employeeImport/ImportUploadStep";
import { ImportSummaryBar } from "../features/admin/employeeImport/ImportSummaryBar";
import { ImportActionBar } from "../features/admin/employeeImport/ImportActionBar";
import { StepStrip, type Step } from "../features/admin/employeeImport/StepStrip";
import { ROLE_OPTIONS } from "../features/admin/employeeImport/importRoles";
import { rowLevel } from "../features/admin/employeeImport/reviewRowStatus";
import { UnsavedDialog } from "../components/ui/UnsavedDialog";
import { useUnsavedWarning } from "../hooks/useUnsavedWarning";
import { messageForError } from "../utils/errorMessages";
import { ApiError } from "../services/api";
import { clearSession } from "../services/session";
import { ImportHistory } from "../features/admin/employeeImport/ImportHistory";
import { ConfirmImportDialog } from "../features/admin/employeeImport/ConfirmImportDialog";
import { confirmFingerprint, newIdempotencyKey } from "../features/admin/employeeImport/importKey";
import { Clock } from "lucide-react";
import { ImportBreadcrumb } from "../features/admin/employeeImport/ImportBreadcrumb";
import { Tabs } from "../features/admin/components/Tabs";
import { EMPLOYEE_TABS, EMPLOYEES_PATH } from "../features/admin/employeeImport/employeeTabs";
import styles from "./AdminEmployeeImportPage.module.css";
import { LoadFailed } from "../features/admin/components/LoadFailed";
import { SectionUnavailableArt } from "../features/admin/components/SectionUnavailableArt";

/** A page is small enough to read without losing the sheet's row numbers. */
const PAGE_SIZE = 25;

function rowsWord(count: number): string {
  return `${count} employee ${count === 1 ? "row" : "rows"}`;
}

/** "1 needs checking" / "3 need checking". */
function statusCount(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

/**
 * Story 8: the Employees → Import page. Step 1 is the template and the upload.
 * Step 2 is the review: counts, chips, the editable table and the sticky action
 * bar. Story 9 adds confirm, which moves to the batch page. Nothing is saved
 * here; the review lives in memory only (P5).
 */
export function AdminEmployeeImportPage() {
  const data = useLoaderData<typeof employeeImportLoader>();
  const token = data.state === "ok" ? data.token : null;
  const { state, loadParsed, editCell, removeRow, restoreRow, recheck, setFilter, reset } =
    useEmployeeImport(token);
  const [page, setPage] = useState(1);
  const [importNotice, setImportNotice] = useState<string | null>(null);
  const [restoredRow, setRestoredRow] = useState<number | null>(null);
  // Held here, not in the dialog: a refusal closes the dialog, and the retry
  // must keep the same invite mode or its fingerprint (and idempotency key)
  // would change — a second batch and a second SMS for one attempt.
  const [inviteMode, setInviteMode] = useState<InviteMode>("now");
  const files = useImportFileActions(token, state.rows, (fileName, out) => {
    loadParsed(fileName, out);
    setPage(1);
    setImportNotice(null);
    setRestoredRow(null);
    setInviteMode("now");
  });

  const hasRows = state.rows.length > 0;
  const navigate = useNavigate();
  const [confirming, setConfirming] = useState(false);
  const [starting, setStarting] = useState(false);
  const [discarding, setDiscarding] = useState(false);
  // One key per confirm attempt; dropped when the rows, mode or file change (story 9 P1).
  const [attempt, setAttempt] = useState<{ key: string; fingerprint: string } | null>(null);
  // A ref, not state: the blocker reads it at navigation time, so the flag is
  // set before navigate() runs (state would still be stale in that same tick).
  const leavingRef = useRef(false);
  const dirty = hasRows;
  useUnsavedWarning(dirty);
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      dirty && !leavingRef.current && currentLocation.pathname !== nextLocation.pathname,
  );

  if (data.state === "failed") {
    return (
      <div className={styles.card}>
        <ImportBreadcrumb current="Bulk import" />
        <Tabs basePath={EMPLOYEES_PATH} tabs={EMPLOYEE_TABS} current="import" />
        {/* The press of space below the tab strip belongs to the page's stack,
            not to the failure layout it shares with every other console card. */}
        <div className={styles.failedTop}>
          <LoadFailed art={<SectionUnavailableArt />}>
            We could not load the import page.
          </LoadFailed>
        </div>
      </div>
    );
  }

  const checking = state.checking;
  // The same derived severity the row badge uses, so the button and the rows
  // can never disagree about who will be created.
  const importable = state.rows.filter((r) => {
    const result = state.results.get(r.rowNumber);
    return result !== undefined && rowLevel(result) !== "error";
  });
  const importCount = importable.length;
  const skippedCount = state.rows.length - importCount;
  // After a failed check the counts are old, so Import and the error download wait for a retry.
  const stale = checking || state.checkError !== null;
  const canDownloadErrors = !stale && state.counts !== null && state.counts.error > 0;

  const filtered = visibleRows(state);
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  // Clamped on render, so a removal or a filter can never leave an empty page.
  const safePage = Math.min(page, pageCount);
  const start = (safePage - 1) * PAGE_SIZE;
  const pageRows = filtered.slice(start, start + PAGE_SIZE);

  async function handleConfirm(mode: "now" | "later") {
    if (token === null || state.fileName === null) return;
    setStarting(true);
    setImportNotice(null);
    const fingerprint = confirmFingerprint(state.fileName, mode, state.rows);
    // Reuse the key only for the same attempt (same rows, mode and file).
    const key =
      attempt !== null && attempt.fingerprint === fingerprint ? attempt.key : newIdempotencyKey();
    setAttempt({ key, fingerprint });
    try {
      const started = await commitImport(
        token,
        // Every row goes to the server, including the ones with errors: the
        // commit re-checks them and records them as skipped, so the result and
        // the history can say how many rows were left out at review.
        { fileName: state.fileName, inviteMode: mode, rows: state.rows },
        key,
      );
      setConfirming(false);
      // Clear the leave warning first, so moving to the batch page is not blocked (P3).
      leavingRef.current = true;
      navigate(`/admin/company/employees/import/${started.batchId}`);
    } catch (error) {
      // The session died while the review was open: sign in again rather than
      // leave the rows on a page that can no longer act (the batch poll does
      // the same).
      if (error instanceof ApiError && error.status === 401) {
        clearSession();
        leavingRef.current = true;
        navigate("/login");
        return;
      }
      // A reused key means the rows changed under it: drop the key so the next confirm starts clean.
      if (error instanceof ApiError && error.errorCode === "IDEMPOTENCY_KEY_REUSED") {
        setAttempt(null);
      }
      // The refusal is shown on the page below the review, so close the dialog
      // that would otherwise hide it — a lapsed plan and a running import alike.
      setConfirming(false);
      setImportNotice(messageForError(error));
    } finally {
      setStarting(false);
    }
  }

  const steps: Step[] = hasRows
    ? [
        { label: "Download Excel file", state: "done" },
        { label: "Upload and check", state: "current" },
        { label: "Add employees", state: "next" },
      ]
    : [
        { label: "Download Excel file", state: "current" },
        { label: "Upload and check", state: "next" },
        { label: "Add employees", state: "next" },
      ];

  return (
    <div className={styles.page}>
      <ImportBreadcrumb current="Bulk import" />
      <Tabs basePath={EMPLOYEES_PATH} tabs={EMPLOYEE_TABS} current="import" />
      <header className={styles.head}>
        <div className={styles.titles}>
          <h1 className={styles.heading}>Add employees in bulk</h1>
          <p className={styles.lede}>
            {hasRows
              ? state.checking
                ? `${rowsWord(state.rows.length)} from ${state.fileName ?? "your file"} · checking your file…`
                : `${rowsWord(state.rows.length)} from ${state.fileName ?? "your file"} · ${state.counts?.ready ?? 0} ready · ${statusCount(state.counts?.warning ?? 0, "needs", "need")} checking · ${statusCount(state.counts?.error ?? 0, "has", "have")} errors`
              : "Add multiple employees at once using one Excel file. You can check everything before adding them."}
          </p>
        </div>
        {hasRows ? (
          <button type="button" className={styles.secondary} onClick={() => setDiscarding(true)}>
            Upload another file
          </button>
        ) : (
          <a className={styles.secondary} href="#recent-imports">
            <Clock size={16} aria-hidden="true" />
            Import history
          </a>
        )}
      </header>

      <StepStrip steps={steps} label="Steps to add employees" />

      {files.notice !== null ? (
        <p className={styles.notice} role="alert">
          {files.notice}
        </p>
      ) : null}
      {!hasRows ? (
        <ImportUploadStep
          busy={files.busy === "parse"}
          error={files.fileError}
          onFile={files.handleFile}
          onTryAgain={files.clearFileError}
          onTemplate={files.handleTemplate}
          templateBusy={files.busy === "template"}
        />
      ) : (
        <section className={styles.review} aria-labelledby="review-heading">
          <div className={styles.reviewCard}>
            <ImportSummaryBar
              counts={state.counts}
              checking={checking}
              filter={state.filter}
              onFilter={(filter) => {
                setFilter(filter);
                setPage(1);
              }}
              removed={state.removed !== null}
              removedRow={state.removed?.row.rowNumber ?? null}
              restoredRow={restoredRow}
              onUndoRemove={() => {
                setRestoredRow(state.removed?.row.rowNumber ?? null);
                restoreRow();
              }}
            />
            {state.checkError !== null ? (
              <p className={styles.inlineNotice} role="alert">
                {state.checkError} The employee counts may not be correct. Please try again.{" "}
                <button type="button" className={styles.linkButton} onClick={recheck}>
                  Try again
                </button>
              </p>
            ) : null}
            {state.ignoredColumns.length > 0 ? (
              <p className={styles.inlineMuted}>
                We skipped these columns because they are not part of the Excel template:{" "}
                {state.ignoredColumns.join(", ")}.
              </p>
            ) : null}
            {filtered.length === 0 ? (
              <p className={styles.empty}>No employees found for this filter.</p>
            ) : (
              <div className={styles.tableWrap}>
                <ReviewTable
                  key={`${safePage}-${state.filter}`}
                  rows={pageRows}
                  results={state.results}
                  offices={data.offices}
                  roles={ROLE_OPTIONS}
                  onEdit={editCell}
                  onRemove={(rowNumber) => {
                    setRestoredRow(null);
                    removeRow(rowNumber);
                  }}
                />
              </div>
            )}
            {filtered.length > 0 ? (
              <ReviewPager
                page={safePage}
                pageCount={pageCount}
                from={start + 1}
                to={start + pageRows.length}
                total={filtered.length}
                onPage={setPage}
              />
            ) : null}
          </div>
          {importNotice !== null ? (
            <p className={styles.notice} role="alert">
              {importNotice}
            </p>
          ) : null}
          <ImportActionBar
            importCount={importCount}
            skippedCount={skippedCount}
            checking={checking}
            downloadBusy={files.busy === "errors"}
            canDownloadErrors={canDownloadErrors}
            disabled={stale || files.busy !== null || importCount === 0}
            onDownload={files.handleErrorRows}
            onImport={() => setConfirming(true)}
          />
        </section>
      )}

      {!hasRows && token !== null ? <ImportHistory token={token} initial={data.history} /> : null}

      {confirming ? (
        <ConfirmImportDialog
          importCount={importCount}
          skippedCount={skippedCount}
          busy={starting}
          mode={inviteMode}
          onMode={setInviteMode}
          onConfirm={handleConfirm}
          onCancel={() => setConfirming(false)}
        />
      ) : null}

      {discarding ? (
        <UnsavedDialog
          title="Upload another file?"
          body="The changes you made to this file will be lost. No employees have been added yet."
          leaveLabel="Discard changes and upload another file"
          stayLabel="Go back and continue editing"
          onStay={() => setDiscarding(false)}
          onLeave={() => {
            setDiscarding(false);
            setPage(1);
            setImportNotice(null);
            setRestoredRow(null);
            setInviteMode("now");
            reset();
          }}
        />
      ) : null}
      {blocker.state === "blocked" ? (
        <UnsavedDialog
          title="Leave this page?"
          body="The changes you made to this file will be lost. No employees have been added yet."
          leaveLabel="Leave page"
          stayLabel="Go back and continue editing"
          onStay={() => blocker.reset()}
          onLeave={() => blocker.proceed()}
        />
      ) : null}
    </div>
  );
}
