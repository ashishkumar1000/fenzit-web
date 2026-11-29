import { useRef, useState } from "react";
import { SkeletonBlock } from "../../../components/ui/Skeleton";
import styles from "./ImportUploadStep.module.css";

/** The client checks only the type and the 5 MB size. The server is the real check. */
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const ACCEPT = ".xlsx,.csv";

type Props = {
  busy: boolean;
  error: string | null;
  onFile: (file: File) => void;
  onTryAgain: () => void;
};

/** Step 1: pick or drop the filled file. Shows the server's file-level error inline. */
export function ImportUploadStep({ busy, error, onFile, onTryAgain }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [localError, setLocalError] = useState<string | null>(null);

  function pick(file: File | undefined) {
    if (!file) return;
    const lower = file.name.toLowerCase();
    if (!lower.endsWith(".xlsx") && !lower.endsWith(".csv")) {
      setLocalError("Upload the .xlsx template or a .csv file.");
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setLocalError("File is too big. Keep it under 5 MB.");
      return;
    }
    setLocalError(null);
    onFile(file);
  }

  const shown = localError ?? error;
  return (
    <section className={styles.step} aria-labelledby="upload-heading">
      <h2 id="upload-heading" className={styles.heading}>
        Upload the filled file
      </h2>
      {busy ? (
        <div className={styles.skeleton} aria-hidden="true">
          <SkeletonBlock width="60%" height={14} />
          <SkeletonBlock width="100%" height={12} />
          <SkeletonBlock width="100%" height={12} />
        </div>
      ) : null}
      <label
        className={styles.drop}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          // Without this the browser opens the dropped file and leaves the page.
          e.preventDefault();
          if (!busy) pick(e.dataTransfer.files[0]);
        }}
      >
        <span className={styles.dropText}>
          {busy ? "Checking your file…" : "Choose an .xlsx or .csv file, or drop it here"}
        </span>
        <input
          ref={input}
          type="file"
          accept={ACCEPT}
          className={styles.hidden}
          disabled={busy}
          onChange={(e) => pick(e.target.files?.[0])}
        />
      </label>
      {shown !== null ? (
        <div className={styles.alert} role="alert">
          <p>{shown}</p>
          <button
            type="button"
            className={styles.retry}
            onClick={() => {
              setLocalError(null);
              onTryAgain();
              if (input.current) input.current.value = "";
            }}
          >
            Try another file
          </button>
        </div>
      ) : null}
    </section>
  );
}
