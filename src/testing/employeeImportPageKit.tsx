import { afterAll, afterEach, beforeAll, beforeEach } from "bun:test";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { routes } from "../app/routes";
import { clearSession, writeSession } from "../services/session";
import type {
  BatchStatusView,
  ImportCounts,
  RowIssue,
  RowResult,
  RowStatus,
} from "../features/admin/employeeImport/employeeImportApi";
import {
  clearApiBase,
  installFetchMock,
  jsonResponse,
  restoreFetchMock,
  sentRequests,
  setRespond,
  useApiBase,
} from "./fetchMock";

// Shared fixtures for the Import page's own state tests: an owner session, the
// real route table, the fetch fake's answers for the loader and the three
// import calls, plus the actions that drive a sheet through the screen. The
// table, the dialog and the history have their own component tests; these
// tests are about the page: what it does when a load dies, a commit is
// refused, the same attempt is retried and rows are unsaved.

const OWNER = {
  id: "u-owner",
  role: "company_admin",
  name: "Ravi Kumar",
  platformAdmin: false,
  email: null,
  countryCode: "+91",
  phoneNumber: "9900000001",
  employeeCode: null,
  status: "active",
  tenant: { id: "tenant-1" },
};

const JSON_TYPE = { "Content-Type": "application/json" };

/** The answers each test aims. Reset by setUpImportPageTests. */
export const importApi: {
  offices: () => Response;
  parse: () => Response;
  validate: () => Response;
  commit: () => Response;
  batch: () => Response;
} = {
  offices: () => jsonResponse([{ id: "o-1", name: "Mumbai" }]),
  parse: () => jsonResponse({ rows: [], results: [], counts: emptyCounts(), ignoredColumns: [] }),
  // Not aimed: a test that edits a cell must answer for the rows it sent.
  validate: () => apiError(500, "VALIDATE_NOT_AIMED"),
  commit: () => jsonResponse({ batchId: "batch-1", total: 1, pending: 1, skipped: 0 }),
  batch: () => jsonResponse(finishedBatch("batch-1")),
};

/** A finished batch page's data, for the trip after a successful commit. */
export function finishedBatch(batchId: string): BatchStatusView {
  return {
    batchId,
    status: "done",
    fileName: "team.xlsx",
    inviteMode: "now",
    total: 1,
    created: 1,
    failed: 0,
    skipped: 0,
    finishedAt: "2026-11-30T10:00:00.000Z",
    rows: [{ rowNumber: 2, name: "Person 2", status: "created", issue: null, smsStatus: "sent" }],
  };
}

export function emptyCounts(): ImportCounts {
  return { total: 0, ready: 0, warning: 0, error: 0 };
}

export function countsOf(results: RowResult[]): ImportCounts {
  return {
    total: results.length,
    ready: results.filter((r) => r.status === "ready").length,
    warning: results.filter((r) => r.status === "warning").length,
    error: results.filter((r) => r.status === "error").length,
  };
}

/** One sheet row as the parse route sends it (cells under `values`). */
export function wire(rowNumber: number, values: Record<string, string> = {}) {
  return {
    rowNumber,
    values: {
      fullName: `Person ${rowNumber}`,
      mobile: `900000${String(rowNumber).padStart(4, "0")}`,
      ...values,
    },
  };
}

export function rowResult(
  rowNumber: number,
  status: RowStatus,
  issues: RowIssue[] = [],
): RowResult {
  return { rowNumber, status, issues };
}

export function errorResult(rowNumber: number): RowResult {
  return rowResult(rowNumber, "error", [
    { column: "Mobile number", level: "error", message: "That mobile number is not right." },
  ]);
}

/** The parse body for one row that is ready as it stands. */
export const READY_PARSE = {
  rows: [wire(2)],
  results: [rowResult(2, "ready")],
  counts: countsOf([rowResult(2, "ready")]),
  ignoredColumns: [],
};

export function apiError(status: number, code: string): Response {
  return new Response(JSON.stringify({ error_code: code, message: code }), {
    status,
    headers: JSON_TYPE,
  });
}

function respond(url: string): Response {
  if (url.endsWith("/api/v1/users/me")) return jsonResponse(OWNER);
  if (url.endsWith("/api/v1/attendance/leave/summary")) {
    return jsonResponse({ counts: { pending: 0 } });
  }
  if (url.endsWith("/api/v1/attendance/offices")) return importApi.offices();
  if (url.endsWith("/api/v1/members/import/batches")) {
    return jsonResponse({ items: [], nextCursor: null });
  }
  if (url.endsWith("/api/v1/members/import/parse")) return importApi.parse();
  if (url.endsWith("/api/v1/members/import/validate")) return importApi.validate();
  if (url.endsWith("/api/v1/members/import/commit")) return importApi.commit();
  if (url.includes("/api/v1/members/import/batches/")) return importApi.batch();
  // The next screen's loader is not this page's business.
  return jsonResponse({});
}

export function renderImportPage(): ReturnType<typeof createMemoryRouter> {
  const router = createMemoryRouter(routes, {
    initialEntries: ["/admin/company/employees/import"],
  });
  render(<RouterProvider router={router} />);
  return router;
}

/** Renders the page and waits for the upload step. */
export async function openImportPage(): Promise<ReturnType<typeof createMemoryRouter>> {
  const router = renderImportPage();
  await screen.findByRole("heading", { name: "Step 1 · Download the Excel file" });
  return router;
}

/** Makes the parse route answer `out` and chooses a file, then waits for the review. */
export async function uploadSheet(out: unknown): Promise<void> {
  importApi.parse = () => jsonResponse(out);
  const input = document.querySelector<HTMLInputElement>('input[type="file"]');
  if (input === null) throw new Error("the upload step has no file input");
  fireEvent.change(input, { target: { files: [new File(["sheet"], "team.xlsx")] } });
  await screen.findByRole("heading", { name: "Review employee details" });
  // findByRole only guarantees the DOM. The effects that react to the new rows
  // (the navigation blocker, the unload warning) commit on a later tick, so
  // flush them here instead of letting every caller race the commit.
  await act(async () => {});
}

export function confirmDialog(): HTMLElement {
  return screen.getByRole("dialog");
}

/** Opens the confirm dialog and confirms with the preselected mode. */
export function confirmImport(): void {
  fireEvent.click(screen.getByRole("button", { name: /^Add \d+ employee/ }));
  const dialog = confirmDialog();
  fireEvent.click(within(dialog).getByRole("button", { name: /^Add \d+ employee/ }));
}

/** Every commit request's idempotency key, oldest first. */
export function commitKeys(): Array<string | null> {
  return commitAttempts().map((a) => a.key);
}

export type CommitAttempt = { key: string | null; inviteMode: string | undefined };

/** Every commit request's key and invite mode, oldest first. */
export function commitAttempts(): CommitAttempt[] {
  return sentRequests()
    .filter((r) => r.url.endsWith("/api/v1/members/import/commit"))
    .map((r) => ({
      key: r.headers.get("X-Idempotency-Key"),
      inviteMode: (r.body as { inviteMode?: string } | undefined)?.inviteMode,
    }));
}

/**
 * Waits for the 300 ms re-check (and its answer) to land. The debounce is a
 * real timer, and React's act wrapper cannot advance it, so this waits inside
 * act rather than polling with waitFor.
 */
export async function settle(ms = 400): Promise<void> {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms));
  });
}

/** Registers the shared setup and teardown for an Import page test file. */
export function setUpImportPageTests(): void {
  const originalShowModal = HTMLDialogElement.prototype.showModal;

  beforeAll(() => {
    useApiBase();
    // happy-dom has no modal dialog stack; the page only needs showModal to exist.
    HTMLDialogElement.prototype.showModal = function showModal() {
      this.setAttribute("open", "");
    };
  });
  afterAll(() => {
    clearApiBase();
    HTMLDialogElement.prototype.showModal = originalShowModal;
  });
  beforeEach(() => {
    importApi.offices = () => jsonResponse([{ id: "o-1", name: "Mumbai" }]);
    importApi.parse = () =>
      jsonResponse({ rows: [], results: [], counts: emptyCounts(), ignoredColumns: [] });
    importApi.validate = () => apiError(500, "VALIDATE_NOT_AIMED");
    importApi.commit = () => jsonResponse({ batchId: "batch-1", total: 1, pending: 1, skipped: 0 });
    installFetchMock();
    setRespond(respond);
    writeSession({ token: "tok-1", name: "Ravi" });
  });
  afterEach(() => {
    restoreFetchMock();
    clearSession();
    window.localStorage.clear();
    cleanup();
  });
}
