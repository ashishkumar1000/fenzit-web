import { useState } from "react";
import { Link, Navigate, useLoaderData } from "react-router";
import type { batchLoader } from "../features/admin/employeeImport/batchLoader";
import { useBatchPolling } from "../features/admin/employeeImport/useBatchPolling";
import { BatchProgress } from "../features/admin/employeeImport/BatchProgress";
import { BatchResult } from "../features/admin/employeeImport/BatchResult";
import { UndoImportSection } from "../features/admin/employeeImport/UndoImportSection";
import {
  downloadFailedRows,
  type BatchStatusView,
} from "../features/admin/employeeImport/employeeImportApi";
import { EMPLOYEES_PATH } from "../features/admin/employeeImport/employeeTabs";
import { saveBlob } from "../features/admin/employeeImport/saveBlob";
import { messageForError } from "../utils/errorMessages";
import { SkeletonBlock } from "../components/ui/Skeleton";
import styles from "./AdminEmployeeBatchPage.module.css";

/**
 * Story 9: one import batch. While it runs, progress. When it ends, the
 * result, the failed-rows file and the undo action. Leaving and coming back
 * shows the live state, because the page reads the batch from the server.
 */
export function AdminEmployeeBatchPage() {
  const data = useLoaderData<typeof batchLoader>();
  if (data.state === "not_found") {
    return (
      <div className={styles.page}>
        <p className={styles.notice} role="alert">
          This import was not found. It may belong to another company or the link is wrong.
        </p>
        <Link to="/admin/company/employees/import" className={styles.link}>
          Back to import
        </Link>
      </div>
    );
  }
  if (data.state === "failed") {
    return (
      <div className={styles.page}>
        <p className={styles.notice} role="alert">
          We could not load this import. Please try again.
        </p>
        <Link to="/admin/company/employees/import" className={styles.link}>
          Back to import
        </Link>
      </div>
    );
  }
  // Keyed by the batch, so a different id starts clean (own timer and state).
  return (
    <BatchView
      key={data.batchId}
      token={data.token}
      batchId={data.batchId}
      initial={data.initial}
    />
  );
}

function BatchView({
  token,
  batchId,
  initial,
}: {
  token: string;
  batchId: string;
  initial: BatchStatusView;
}) {
  const [retryKey, setRetryKey] = useState(0);
  const poll = useBatchPolling(token, batchId, retryKey, initial);
  const [notice, setNotice] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);

  async function handleFailedRows() {
    setDownloading(true);
    setNotice(null);
    try {
      saveBlob(await downloadFailedRows(token, batchId), "fenzit-employees-failed-rows.xlsx");
    } catch (error) {
      setNotice(messageForError(error));
    } finally {
      setDownloading(false);
    }
  }

  if (poll.phase === "loading") {
    return (
      <div className={styles.page} aria-busy="true">
        <SkeletonBlock width="40%" height={20} />
        <SkeletonBlock width="100%" height={12} />
        <SkeletonBlock width="100%" height={12} />
        <p className={styles.muted}>Loading the import…</p>
      </div>
    );
  }
  if (poll.phase === "error" && poll.signedOut) return <Navigate to="/login" replace />;
  if (poll.phase === "error") {
    return (
      <div className={styles.page}>
        <p className={styles.notice} role="alert">
          {poll.message}
        </p>
        <button
          type="button"
          className={styles.secondary}
          onClick={() => setRetryKey((k) => k + 1)}
        >
          Try again
        </button>
      </div>
    );
  }

  const batch = poll.batch;
  const running = batch.status === "running";
  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <h1 className={styles.fileName}>{batch.fileName}</h1>
        <Link to="/admin/company/employees/import" className={styles.link}>
          Back to import
        </Link>
        {running ? null : (
          <Link to={EMPLOYEES_PATH} className={styles.link}>
            Go to employees
          </Link>
        )}
      </header>
      {running ? (
        <BatchProgress batch={batch} />
      ) : (
        <>
          <BatchResult batch={batch} />
          {batch.failed + batch.skipped > 0 ? (
            <button
              type="button"
              className={styles.secondary}
              onClick={handleFailedRows}
              disabled={downloading}
            >
              {downloading ? "Preparing…" : "Download failed rows"}
            </button>
          ) : null}
          <UndoImportSection
            token={token}
            batch={batch}
            onUndone={() => setRetryKey((k) => k + 1)}
          />
        </>
      )}
      {notice !== null ? (
        <p className={styles.notice} role="alert">
          {notice}
        </p>
      ) : null}
    </div>
  );
}
