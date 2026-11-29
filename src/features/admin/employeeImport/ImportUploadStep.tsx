import { useRef, useState } from "react";
import { Calendar, CircleCheck, Download, List, Upload } from "lucide-react";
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
  onTemplate: () => void;
  templateBusy: boolean;
};

/**
 * Step 1: get the sheet, then give it back filled. Two numbered cards, because
 * the person's first question is "what do I do", not "what is this product".
 */
export function ImportUploadStep({
  busy,
  error,
  onFile,
  onTryAgain,
  onTemplate,
  templateBusy,
}: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [over, setOver] = useState(false);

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
    <div className={styles.steps}>
      <section className={styles.card} aria-labelledby="template-heading">
        <div className={styles.cardHead}>
          <div className={styles.headText}>
            <h2 id="template-heading" className={styles.heading}>
              Step 1 · Get the template
            </h2>
            <p className={styles.muted}>
              The sheet already has your roles, offices and skill list in its dropdowns. Required
              columns are marked with an asterisk.
            </p>
          </div>
          <div className={styles.templateAction}>
            <button
              type="button"
              className={styles.templateButton}
              onClick={onTemplate}
              disabled={templateBusy}
            >
              <Download size={16} aria-hidden="true" />
              {templateBusy ? "Downloading…" : "Download template"}
            </button>
            <span className={styles.fileName}>fenzit-employees-template.xlsx</span>
          </div>
        </div>
        <ul className={styles.facts}>
          <li>
            <List size={18} aria-hidden="true" />
            <span>20 columns · 2 required: Full name and Mobile number</span>
          </li>
          <li>
            <Calendar size={18} aria-hidden="true" />
            <span>Dates as DD/MM/YYYY</span>
          </li>
          <li>
            <CircleCheck size={18} aria-hidden="true" />
            <span>Up to 500 employees per file, 5 MB</span>
          </li>
        </ul>
      </section>

      <section className={styles.card} aria-labelledby="upload-heading">
        <div className={styles.cardHead}>
          <h2 id="upload-heading" className={styles.heading}>
            Step 2 · Upload the filled sheet
          </h2>
        </div>
        {busy ? (
          <div className={styles.skeleton} aria-hidden="true">
            <SkeletonBlock width="60%" height={14} />
            <SkeletonBlock width="100%" height={12} />
            <SkeletonBlock width="100%" height={12} />
          </div>
        ) : null}
        <label
          className={styles.drop}
          data-over={over}
          onDragOver={(e) => {
            e.preventDefault();
            if (!busy) setOver(true);
          }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => {
            // Without this the browser opens the dropped file and leaves the page.
            e.preventDefault();
            setOver(false);
            if (!busy) pick(e.dataTransfer.files[0]);
          }}
        >
          <Upload size={28} className={styles.dropIcon} aria-hidden="true" />
          <span className={styles.dropText}>
            {busy ? "Checking your file…" : over ? "Drop it here" : "Drop the file here"}
          </span>
          <span className={styles.or}>or</span>
          <span className={styles.choose}>Choose a file</span>
          <span className={styles.hint}>Excel .xlsx or .csv, up to 5 MB</span>
          <input
            ref={input}
            type="file"
            accept={ACCEPT}
            className={styles.hidden}
            disabled={busy}
            onChange={(e) => pick(e.target.files?.[0])}
          />
        </label>
        <p className={styles.muted}>
          Every row is checked before anything is saved. You can fix a cell, remove a row, or
          download the rows with errors.
        </p>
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
              Choose another file
            </button>
          </div>
        ) : null}
      </section>
    </div>
  );
}
