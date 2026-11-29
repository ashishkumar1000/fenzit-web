import { useRef, useState } from "react";
import { useBlocker, useLoaderData, useNavigate } from "react-router";
import type { employeeImportLoader } from "../features/admin/employeeImport/loaders";
import { commitImport } from "../features/admin/employeeImport/employeeImportApi";
import { useEmployeeImport } from "../features/admin/employeeImport/useEmployeeImport";
import { useImportFileActions } from "../features/admin/employeeImport/useImportFileActions";
import { visibleRows } from "../features/admin/employeeImport/importReducer";
import { ReviewTable } from "../features/admin/employeeImport/ReviewTable";
import { ImportUploadStep } from "../features/admin/employeeImport/ImportUploadStep";
import { ImportSummaryBar } from "../features/admin/employeeImport/ImportSummaryBar";
import { ROLE_OPTIONS } from "../features/admin/employeeImport/importRoles";
import { UnsavedDialog } from "../components/ui/UnsavedDialog";
import { useUnsavedWarning } from "../hooks/useUnsavedWarning";
import { messageForError } from "../utils/errorMessages";
import { ApiError } from "../services/api";
import { ImportHistory } from "../features/admin/employeeImport/ImportHistory";
import { ConfirmImportDialog } from "../features/admin/employeeImport/ConfirmImportDialog";
import { confirmFingerprint, newIdempotencyKey } from "../features/admin/employeeImport/importKey";
import { Tabs } from "../features/admin/components/Tabs";
import { EMPLOYEE_TABS, EMPLOYEES_PATH } from "../features/admin/employeeImport/employeeTabs";
import styles from "./AdminEmployeeImportPage.module.css";

/**
 * Story 8: the Employees → Import page. Step 1 is the template and the upload.
 * Step 2 is the review: a summary, the filter chips, the editable table and
 * the error-rows download. Story 9 adds confirm, which moves to the batch page.
 * Nothing is saved here; the review lives in memory only (P5).
 */
export function AdminEmployeeImportPage() {
  const data = useLoaderData<typeof employeeImportLoader>();
  const token = data.state === "ok" ? data.token : null;
  const { state, loadParsed, editCell, removeRow, restoreRow, recheck, setFilter, reset } =
    useEmployeeImport(token);
  const files = useImportFileActions(token, state.rows, loadParsed);

  const hasRows = state.rows.length > 0;
  const navigate = useNavigate();
  const [confirming, setConfirming] = useState(false);
  const [starting, setStarting] = useState(false);
  const [discarding, setDiscarding] = useState(false);
  // One key per confirm attempt; dropped when the rows, mode or file change (story 9 P1).
  const [attempt, setAttempt] = useState<{ key: string; fingerprint: string } | null>(null);
  const [importNotice, setImportNotice] = useState<string | null>(null);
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
        <Tabs basePath={EMPLOYEES_PATH} tabs={EMPLOYEE_TABS} current="import" />
        <p className={styles.failed} role="alert">
          We could not load the import page. Please go back to the menu and open this page again.
        </p>
      </div>
    );
  }

  const checking = state.checking;
  const importable = state.rows.filter((r) => state.results.get(r.rowNumber)?.status !== "error");
  const importCount = importable.length;
  const skippedCount = state.rows.length - importCount;
  // After a failed check the counts are old, so Import and the error download wait for a retry.
  const stale = checking || state.checkError !== null;

  async function handleConfirm(mode: "now" | "later") {
    if (token === null || state.fileName === null) return;
    setStarting(true);
    setImportNotice(null);
    const fingerprint = confirmFingerprint(state.fileName, mode, importable);
    // Reuse the key only for the same attempt (same rows, mode and file).
    const key =
      attempt !== null && attempt.fingerprint === fingerprint ? attempt.key : newIdempotencyKey();
    setAttempt({ key, fingerprint });
    try {
      const started = await commitImport(
        token,
        { fileName: state.fileName, inviteMode: mode, rows: importable },
        key,
      );
      setConfirming(false);
      // Clear the leave warning first, so moving to the batch page is not blocked (P3).
      leavingRef.current = true;
      navigate(`/admin/company/employees/import/${started.batchId}`);
    } catch (error) {
      // A reused key means the rows changed under it: drop the key so the next confirm starts clean.
      if (error instanceof ApiError && error.errorCode === "IDEMPOTENCY_KEY_REUSED") {
        setAttempt(null);
      }
      // A running import shows its notice on the page; close the dialog so the notice is visible.
      if (error instanceof ApiError && error.errorCode === "IMPORT_ALREADY_RUNNING") {
        setConfirming(false);
      }
      setImportNotice(messageForError(error));
    } finally {
      setStarting(false);
    }
  }
  const canDownloadErrors = !stale && state.counts !== null && state.counts.error > 0;

  return (
    <div className={styles.page}>
      <Tabs basePath={EMPLOYEES_PATH} tabs={EMPLOYEE_TABS} current="import" />
      <header className={styles.head}>
        <h1 className={styles.heading}>Import employees</h1>
        <p className={styles.lede}>
          Download the template, fill it in, and upload it here. You can fix any row before you
          import. Nothing is added until you confirm.
        </p>
        <button
          type="button"
          className={styles.linkButton}
          onClick={files.handleTemplate}
          disabled={files.busy !== null || token === null}
        >
          {files.busy === "template" ? "Downloading…" : "Download template"}
        </button>
      </header>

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
        />
      ) : (
        <section className={styles.review} aria-labelledby="review-heading">
          <h2 id="review-heading" className={styles.subheading}>
            Review {state.fileName ?? "file"}
          </h2>
          <ImportSummaryBar
            counts={state.counts}
            checking={checking}
            filter={state.filter}
            onFilter={setFilter}
            removed={state.removed !== null}
            removedRow={state.removed?.row.rowNumber ?? null}
            onUndoRemove={restoreRow}
          />
          {state.checkError !== null ? (
            <p className={styles.notice} role="alert">
              {state.checkError} The counts may be out of date.{" "}
              <button type="button" className={styles.linkButton} onClick={recheck}>
                Try again
              </button>
            </p>
          ) : null}
          {state.ignoredColumns.length > 0 ? (
            <p className={styles.muted}>
              We skipped these columns because they are not in the template:{" "}
              {state.ignoredColumns.join(", ")}.
            </p>
          ) : null}
          <ReviewTable
            rows={visibleRows(state)}
            results={state.results}
            offices={data.offices}
            roles={ROLE_OPTIONS}
            onEdit={editCell}
            onRemove={removeRow}
          />
          {visibleRows(state).length === 0 ? (
            <p className={styles.muted}>No rows match this filter.</p>
          ) : null}
          <div className={styles.actions}>
            <button
              type="button"
              className={styles.secondary}
              onClick={files.handleErrorRows}
              disabled={!canDownloadErrors || files.busy !== null}
              aria-describedby={checking ? "checking-note" : undefined}
            >
              {files.busy === "errors" ? "Preparing…" : "Download rows with errors (.xlsx)"}
            </button>
            {checking ? (
              <span id="checking-note" className={styles.muted}>
                Checking…
              </span>
            ) : null}
            <button
              type="button"
              className={styles.primary}
              onClick={() => setConfirming(true)}
              disabled={stale || files.busy !== null || importCount === 0}
              aria-describedby={importCount === 0 ? "no-ready-note" : undefined}
            >
              {importCount === 0
                ? "Import"
                : `Import ${importCount} ${importCount === 1 ? "employee" : "employees"}`}
            </button>
            {importCount === 0 ? (
              <span id="no-ready-note" className={styles.muted}>
                No rows are ready to import.
              </span>
            ) : null}
            <button type="button" className={styles.linkButton} onClick={() => setDiscarding(true)}>
              Upload another file
            </button>
          </div>
          {!canDownloadErrors && !stale && state.counts !== null && state.counts.error === 0 ? (
            <p className={styles.muted}>No rows have errors.</p>
          ) : null}
        </section>
      )}

      {!hasRows && token !== null ? <ImportHistory token={token} initial={data.history} /> : null}

      {confirming ? (
        <ConfirmImportDialog
          importCount={importCount}
          skippedCount={skippedCount}
          busy={starting}
          onConfirm={handleConfirm}
          onCancel={() => setConfirming(false)}
        />
      ) : null}
      {importNotice !== null ? (
        <p className={styles.notice} role="alert">
          {importNotice}
        </p>
      ) : null}

      {discarding ? (
        <UnsavedDialog
          title="Upload another file?"
          body="The rows you checked here will be lost. Nothing has been saved yet."
          leaveLabel="Discard and upload another"
          onStay={() => setDiscarding(false)}
          onLeave={() => {
            setDiscarding(false);
            reset();
          }}
        />
      ) : null}
      {blocker.state === "blocked" ? (
        <UnsavedDialog
          title="Leave the import?"
          body="The rows you checked here will be lost. Nothing has been saved yet."
          leaveLabel="Leave import"
          onStay={() => blocker.reset()}
          onLeave={() => blocker.proceed()}
        />
      ) : null}
    </div>
  );
}
