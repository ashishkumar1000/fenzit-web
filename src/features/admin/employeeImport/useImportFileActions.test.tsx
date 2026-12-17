import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { act, renderHook } from "@testing-library/react";
import {
  clearApiBase,
  installFetchMock,
  jsonResponse,
  restoreFetchMock,
  sentRequests,
  setRespond,
  useApiBase,
} from "../../../testing/fetchMock";
import { useImportFileActions } from "./useImportFileActions";
import type { ImportRow, ParseOutput } from "./employeeImportApi";

// The import page's three file actions: parse the chosen sheet, download the
// template, download the error rows. Each one holds its own busy flag, maps a
// failure to plain English, and refuses to act without a token.

const TOKEN = "tok-1";
const ROWS: ImportRow[] = [{ rowNumber: 2, fullName: "Asha Rao", mobile: "9000000001" }];
const XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

/** Captures the blob and file name of a downloaded file without navigating. */
function captureDownloads(): {
  blobs: Blob[];
  names: string[];
  stop: () => void;
} {
  const blobs: Blob[] = [];
  const names: string[] = [];
  const realCreate = URL.createObjectURL;
  const realRevoke = URL.revokeObjectURL;
  const listener = (event: Event) => {
    event.preventDefault();
    const link = event.target;
    if (link instanceof HTMLAnchorElement && link.download) names.push(link.download);
  };
  document.addEventListener("click", listener, { capture: true });
  URL.createObjectURL = (value: Blob | MediaSource) => {
    blobs.push(value as Blob);
    return "blob:test";
  };
  URL.revokeObjectURL = () => undefined;
  return {
    blobs,
    names,
    stop: () => {
      document.removeEventListener("click", listener, { capture: true });
      URL.createObjectURL = realCreate;
      URL.revokeObjectURL = realRevoke;
    },
  };
}

function wireParse() {
  return {
    rows: [{ rowNumber: 2, values: { fullName: "Asha Rao", mobile: "9000000001" } }],
    results: [{ rowNumber: 2, status: "ready", issues: [] }],
    counts: { total: 1, ready: 1, warning: 0, error: 0 },
    ignoredColumns: [],
  };
}

beforeAll(() => useApiBase());
afterAll(() => clearApiBase());
beforeEach(() => installFetchMock());
afterEach(() => restoreFetchMock());

describe("useImportFileActions: parse", () => {
  it("parses the chosen file, holds the parse busy flag, and hands over the result", async () => {
    const answer = deferred<Response>();
    setRespond(() => answer.promise);
    const parsed: Array<{ fileName: string; out: ParseOutput }> = [];
    const { result } = renderHook(() =>
      useImportFileActions(TOKEN, ROWS, (fileName, out) => parsed.push({ fileName, out })),
    );
    const file = new File(["sheet"], "team.csv");
    let request: Promise<void> = Promise.resolve();
    act(() => {
      request = result.current.handleFile(file);
    });
    expect(result.current.busy).toBe("parse");
    await act(async () => {
      answer.resolve(jsonResponse(wireParse()));
      await request;
    });
    expect(result.current.busy).toBeNull();
    expect(parsed).toHaveLength(1);
    expect(parsed[0].fileName).toBe("team.csv");
    expect(parsed[0].out.rows).toEqual([
      { rowNumber: 2, fullName: "Asha Rao", mobile: "9000000001", numericColumns: [] },
    ]);
    const [call] = sentRequests();
    expect(call.method).toBe("POST");
    expect(call.url).toContain("/api/v1/members/import/parse");
    expect(call.headers.get("Authorization")).toBe(`Bearer ${TOKEN}`);
  });

  it("shows a 400 file-level refusal verbatim and clears it when asked", async () => {
    setRespond(() =>
      jsonResponse(
        { error_code: "VALIDATION_ERROR", message: "This template is out of date." },
        400,
      ),
    );
    const parsed: ParseOutput[] = [];
    const { result } = renderHook(() =>
      useImportFileActions(TOKEN, ROWS, (_name, out) => parsed.push(out)),
    );
    await act(async () => {
      await result.current.handleFile(new File(["sheet"], "team.xlsx"));
    });
    expect(result.current.fileError).toBe("This template is out of date.");
    expect(result.current.busy).toBeNull();
    expect(parsed).toHaveLength(0);
    act(() => result.current.clearFileError());
    expect(result.current.fileError).toBeNull();
  });

  it("sends nothing when there is no token", async () => {
    const calls: ParseOutput[] = [];
    const { result } = renderHook(() =>
      useImportFileActions(null, ROWS, (_name, out) => calls.push(out)),
    );
    await act(async () => {
      await result.current.handleFile(new File(["sheet"], "team.xlsx"));
      await result.current.handleTemplate();
      await result.current.handleErrorRows();
    });
    expect(sentRequests()).toHaveLength(0);
    expect(result.current.busy).toBeNull();
    expect(result.current.fileError).toBeNull();
    expect(result.current.notice).toBeNull();
    expect(calls).toHaveLength(0);
  });
});

describe("useImportFileActions: downloads", () => {
  it("downloads the template under its shipped file name while the button says busy", async () => {
    const capture = captureDownloads();
    const answer = deferred<Response>();
    setRespond(() => answer.promise);
    const { result } = renderHook(() => useImportFileActions(TOKEN, ROWS, () => undefined));
    let request: Promise<void> = Promise.resolve();
    act(() => {
      request = result.current.handleTemplate();
    });
    expect(result.current.busy).toBe("template");
    await act(async () => {
      answer.resolve(
        new Response(new Blob(["template"]), {
          status: 200,
          headers: { "Content-Type": XLSX },
        }),
      );
      await request;
    });
    capture.stop();
    expect(result.current.busy).toBeNull();
    expect(capture.names).toEqual(["fenzit-employees-template.xlsx"]);
    expect(await capture.blobs[0].text()).toBe("template");
    expect(sentRequests()[0].url).toContain("/api/v1/members/import/template");
  });

  it("downloads the error rows as a POST of the current rows under its own file name", async () => {
    const capture = captureDownloads();
    setRespond(
      () =>
        new Response(new Blob(["errors"]), {
          status: 200,
          headers: { "Content-Type": XLSX },
        }),
    );
    const { result } = renderHook(() => useImportFileActions(TOKEN, ROWS, () => undefined));
    await act(async () => {
      await result.current.handleErrorRows();
    });
    capture.stop();
    expect(capture.names).toEqual(["fenzit-employees-error-rows.xlsx"]);
    const [call] = sentRequests();
    expect(call.method).toBe("POST");
    expect(call.url).toContain("/api/v1/members/import/error-rows");
    expect(call.body).toEqual({ rows: ROWS });
    expect(result.current.notice).toBeNull();
  });

  it("shows a mapped notice when a download fails and clears it on the next try", async () => {
    setRespond(() => jsonResponse({ error_code: "RESOURCE_NOT_FOUND", message: "gone" }, 404));
    const { result } = renderHook(() => useImportFileActions(TOKEN, ROWS, () => undefined));
    await act(async () => {
      await result.current.handleTemplate();
    });
    expect(result.current.notice).toBe(
      "We could not find this information. It may have been removed.",
    );
    expect(result.current.fileError).toBeNull();
    expect(result.current.busy).toBeNull();

    const capture = captureDownloads();
    setRespond(
      () =>
        new Response(new Blob(["errors"]), {
          status: 200,
          headers: { "Content-Type": XLSX },
        }),
    );
    await act(async () => {
      await result.current.handleErrorRows();
    });
    capture.stop();
    expect(result.current.notice).toBeNull();
  });
});
