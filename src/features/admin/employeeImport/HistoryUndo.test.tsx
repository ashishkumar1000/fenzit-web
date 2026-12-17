import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import {
  clearApiBase,
  installFetchMock,
  jsonResponse,
  restoreFetchMock,
  sentRequests,
  setRespond,
  useApiBase,
} from "../../../testing/fetchMock";
import type { HistoryItem } from "./employeeImportApi";
import { HistoryUndoPanel } from "./HistoryUndo";

// The undo panel under a history row: it states how many employees will go,
// focuses itself once, posts with a stable key on retry, and maps blocked,
// already-undone and other failures without closing itself on a refusal.

const item = (over: Partial<HistoryItem> = {}): HistoryItem => ({
  batchId: "b-1",
  fileName: "team.xlsx",
  createdByName: "Asha",
  createdAt: "2026-11-20T10:00:00.000Z",
  status: "done",
  total: 2,
  created: 2,
  failed: 0,
  skipped: 0,
  undoneAt: null,
  ...over,
});

function mount(over: Partial<HistoryItem> = {}) {
  const calls = { closed: 0, undone: 0 };
  render(
    <HistoryUndoPanel
      token="tok-1"
      item={item(over)}
      onClose={() => {
        calls.closed += 1;
      }}
      onUndone={() => {
        calls.undone += 1;
      }}
    />,
  );
  return calls;
}

function apiError(status: number, code: string, body: Record<string, unknown> = {}): Response {
  return jsonResponse({ error_code: code, message: code, ...body }, status);
}

function undoRequests() {
  return sentRequests().filter((request) => request.url.endsWith("/undo"));
}

beforeAll(() => useApiBase());
afterAll(() => clearApiBase());
beforeEach(() => installFetchMock());
afterEach(() => restoreFetchMock());

describe("HistoryUndoPanel: focus and copy", () => {
  it("takes focus once, keeps it on the clicked Undo button while busy, and states the count", async () => {
    let release: (response: Response) => void = () => undefined;
    setRespond(
      () =>
        new Promise<Response>((resolve) => {
          release = resolve;
        }),
    );
    mount({ created: 1 });
    const panel = screen.getByRole("group", { name: "Confirm removal" });
    expect(document.activeElement).toBe(panel);
    expect(
      screen.getByText(/Undoing this import will remove the 1 employee it added/),
    ).toBeInTheDocument();

    const undo = screen.getByRole("button", { name: "Undo import" });
    undo.focus();
    fireEvent.click(undo);
    const busy = screen.getByRole("button", { name: "Reversing import…" });
    expect(document.activeElement).toBe(busy);
    expect(document.activeElement).not.toBe(panel);

    release(jsonResponse({ batchId: "b-1", removed: 1 }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Undo import" })).toBeEnabled());

    cleanup();
    mount({ created: 4 });
    expect(
      screen.getByText(/Undoing this import will remove the 4 employees it added/),
    ).toBeInTheDocument();
  });

  it("Keep employees closes the panel without sending anything", () => {
    const calls = mount();
    fireEvent.click(screen.getByRole("button", { name: "Keep employees" }));
    expect(calls.closed).toBe(1);
    expect(calls.undone).toBe(0);
    expect(sentRequests()).toHaveLength(0);
  });
});

describe("HistoryUndoPanel: confirm and refusals", () => {
  it("posts the undo with a key, locks while busy, then closes and marks the row undone", async () => {
    let release: (response: Response) => void = () => undefined;
    setRespond(
      () =>
        new Promise<Response>((resolve) => {
          release = resolve;
        }),
    );
    const calls = mount();
    fireEvent.click(screen.getByRole("button", { name: "Undo import" }));
    expect(screen.getByRole("button", { name: "Reversing import…" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Keep employees" })).toBeDisabled();

    release(jsonResponse({ batchId: "b-1", removed: 2 }));
    await waitFor(() => expect(calls.undone).toBe(1));
    expect(calls.closed).toBe(1);
    const [call] = undoRequests();
    expect(call.method).toBe("POST");
    expect(call.url).toBe("https://api.test.example/api/v1/members/import/batches/b-1/undo");
    expect(call.headers.get("Authorization")).toBe("Bearer tok-1");
    expect(call.headers.get("X-Idempotency-Key")).toBeTruthy();
  });

  it("an already-undone reply still closes and refreshes the row", async () => {
    setRespond(() => apiError(409, "IMPORT_ALREADY_UNDONE"));
    const calls = mount();
    fireEvent.click(screen.getByRole("button", { name: "Undo import" }));
    await waitFor(() => expect(calls.undone).toBe(1));
    expect(calls.closed).toBe(1);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("a blocked refusal names the people, stays open, and reuses the key on retry", async () => {
    setRespond(() =>
      apiError(409, "IMPORT_UNDO_BLOCKED", {
        blockers: [{ name: "Asha Rao", reason: "Signed in" }],
      }),
    );
    const calls = mount();
    fireEvent.click(screen.getByRole("button", { name: "Undo import" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "These employees are already using Fenzit, so this import cannot be reversed. No changes were made.",
    );
    expect(
      screen.getByText("Cannot undo because these employees are already using Fenzit: Asha Rao"),
    ).toBeInTheDocument();
    expect(calls.closed).toBe(0);
    expect(calls.undone).toBe(0);
    // The failed attempt leaves the panel open and the Undo button active again.
    const retry = screen.getByRole("button", { name: "Undo import" });
    expect(retry).toBeEnabled();
    fireEvent.click(retry);
    await waitFor(() => expect(undoRequests()).toHaveLength(2));
    expect(undoRequests()[1].headers.get("X-Idempotency-Key")).toBe(
      undoRequests()[0].headers.get("X-Idempotency-Key"),
    );
  });

  it("a server failure maps to a plain sentence and leaves the panel open", async () => {
    setRespond(() => apiError(500, "INTERNAL_ERROR"));
    const calls = mount();
    fireEvent.click(screen.getByRole("button", { name: "Undo import" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Something went wrong. Please try again in a few moments.",
    );
    expect(screen.queryByText(/Cannot undo because/)).toBeNull();
    expect(calls.closed).toBe(0);
    expect(calls.undone).toBe(0);
  });
});
