import { useState } from "react";
import { Link, Navigate, useLoaderData } from "react-router";
import { Clock } from "lucide-react";
import type { batchLoader } from "../features/admin/employeeImport/batchLoader";
import { useBatchPolling } from "../features/admin/employeeImport/useBatchPolling";
import { BatchProgress } from "../features/admin/employeeImport/BatchProgress";
import { BatchResult } from "../features/admin/employeeImport/BatchResult";
import { UndoImportSection } from "../features/admin/employeeImport/UndoImportSection";
import { StepStrip, type Step } from "../features/admin/employeeImport/StepStrip";
import { ImportBreadcrumb } from "../features/admin/employeeImport/ImportBreadcrumb";
import {
  downloadFailedRows,
  type BatchStatusView,
} from "../features/admin/employeeImport/employeeImportApi";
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
          We could not find this import. It may belong to another company, or the link may be
          incorrect.
        </p>
        <Link to="/admin/company/employees/import" className={styles.secondaryLink}>
          Back to import
        </Link>
      </div>
    );
  }
  if (data.state === "failed") {
    return (
      <div className={styles.page}>
        <p className={styles.notice} role="alert">
          We could not load the import details. Please try again.
        </p>
        <Link to="/admin/company/employees/import" className={styles.secondaryLink}>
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
        <SkeletonBlock width="40%" height={24} />
        <SkeletonBlock width="100%" height={12} />
        <SkeletonBlock width="100%" height={12} />
        <p className={styles.lede}>Loading import details…</p>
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
          className={styles.secondaryLink}
          onClick={() => setRetryKey((k) => k + 1)}
        >
          Try again
        </button>
      </div>
    );
  }

  const batch = poll.batch;
  const running = batch.status === "running";
  const steps: Step[] = [
    { label: "Download Excel file", state: "done" },
    { label: "Upload and check", state: "done" },
    { label: "Add employees", state: running ? "current" : "done" },
  ];
  const title =
    batch.status === "undone"
      ? "Import reversed"
      : running
        ? "Adding employees"
        : batch.status === "interrupted"
          ? "Import stopped"
          : "Employees added successfully";

  return (
    <div className={`${styles.page} ${running ? styles.narrow : ""}`}>
      <ImportBreadcrumb current="Bulk import" />
      <header className={styles.head}>
        <div className={styles.titles}>
          <h1 className={styles.heading}>{title}</h1>
          <p className={styles.lede}>
            {batch.fileName}
            {running
              ? " · This will continue even if you leave this page."
              : batch.finishedAt !== null
                ? ` · finished at ${new Date(batch.finishedAt).toLocaleTimeString([], {
                    hour: "numeric",
                    minute: "2-digit",
                  })}`
                : ""}
          </p>
        </div>
        <div className={styles.headerActions}>
          <Link to="/admin/company/employees/import" className={styles.secondaryLink}>
            <Clock size={16} aria-hidden="true" />
            Import history
          </Link>
        </div>
      </header>

      <StepStrip
        steps={steps}
        label="Steps to add employees"
        variant={running ? "plain" : "card"}
      />

      {running ? (
        <BatchProgress batch={batch} />
      ) : (
        <>
          <BatchResult
            batch={batch}
            onDownloadFailedRows={handleFailedRows}
            downloading={downloading}
          />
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
