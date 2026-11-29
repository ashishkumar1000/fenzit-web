import { useState } from "react";
import { messageForError } from "../../../utils/errorMessages";
import {
  downloadErrorRows,
  downloadTemplate,
  parseFile,
  type ImportRow,
  type ParseOutput,
} from "./employeeImportApi";
import { parseErrorText } from "./parseErrorText";
import { saveBlob } from "./saveBlob";

export type ImportBusy = null | "parse" | "template" | "errors";

/**
 * The import page's three file actions: parse an upload, download the template,
 * download the rows with errors. Split out of the page to keep it short.
 */
export function useImportFileActions(
  token: string | null,
  rows: ImportRow[],
  onParsed: (fileName: string, out: ParseOutput) => void,
) {
  const [busy, setBusy] = useState<ImportBusy>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function handleFile(file: File) {
    if (token === null) return;
    setBusy("parse");
    setFileError(null);
    setNotice(null);
    try {
      onParsed(file.name, await parseFile(token, file));
    } catch (error) {
      setFileError(parseErrorText(error));
    } finally {
      setBusy(null);
    }
  }

  async function download(kind: "template" | "errors") {
    if (token === null) return;
    setBusy(kind);
    setNotice(null);
    try {
      if (kind === "template") {
        saveBlob(await downloadTemplate(token), "fenzit-employees-template.xlsx");
      } else {
        saveBlob(await downloadErrorRows(token, rows), "fenzit-employees-error-rows.xlsx");
      }
    } catch (error) {
      setNotice(messageForError(error));
    } finally {
      setBusy(null);
    }
  }

  return {
    busy,
    fileError,
    notice,
    clearFileError: () => setFileError(null),
    handleFile,
    handleTemplate: () => download("template"),
    handleErrorRows: () => download("errors"),
  };
}
