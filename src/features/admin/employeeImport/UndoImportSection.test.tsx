import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import {
  clearApiBase,
  installFetchMock,
  jsonResponse,
  restoreFetchMock,
  sentRequests,
  setRespond,
  useApiBase,
} from "../../../testing/fetchMock";
import type { BatchStatusView } from "./employeeImportApi";
import { UndoImportSection } from "./UndoImportSection";

// The batch page's undo action: only a finished or interrupted import that
// created people can be reversed; the confirm panel explains the count, keeps
// its idempotency key across a retry, and reads every refusal in plain English.

const batch = (over: Partial<BatchStatusView> = {}): BatchStatusView => ({
  batchId: "b-1",
  status: "done",
  fileName: "team.xlsx",
  inviteMode: "later",
  total: 2,
  created: 2,
  failed: 0,
  skipped: 0,
  finishedAt: "2026-11-30T10:00:00.000Z",
  rows: [],
  ...over,
});

function mount(b: BatchStatusView = batch(), onUndone: () => void = () => undefined) {
  const view = render(<UndoImportSection token="tok-1" batch={b} onUndone={onUndone} />);
  return { ...view, onUndone };
}

function apiError(status: number, code: string, body: Record<string, unknown> = {}): Response {
  return jsonResponse({ error_code: code, message: code, ...body }, status);
}

function undoRequests() {
  return sentRequests().filter((request) => request.url.endsWith("/undo"));
}

function openAndConfirm(): void {
  fireEvent.click(screen.getByRole("button", { name: "Undo import" }));
  const panel = screen.getByRole("group", { name: "Confirm removal" });
  fireEvent.click(within(panel).getByRole("button", { name: "Undo import" }));
}

beforeAll(() => useApiBase());
afterAll(() => clearApiBase());
beforeEach(() => installFetchMock());
afterEach(() => restoreFetchMock());

describe("UndoImportSection: when undo is offered", () => {
  it("offers undo on a finished or interrupted import that created employees", () => {
    for (const status of ["done", "interrupted"] as const) {
      const view = mount(batch({ status }));
      expect(screen.getByRole("heading", { name: "Undo employee import" })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Undo import" })).toBeEnabled();
      view.unmount();
    }
  });

  it("renders nothing for a running import or one that added nobody", () => {
    for (const over of [{ status: "running" as const }, { created: 0 }]) {
      const view = mount(batch(over));
      expect(view.container).toBeEmptyDOMElement();
      view.unmount();
    }
  });

  it("a reversed import shows only the reversal note and no undo action", () => {
    mount(batch({ status: "undone" }));
    expect(
      screen.getByText(
        "This import has been reversed. All employees added through it have been removed.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Undo import" })).toBeNull();
  });
});

describe("UndoImportSection: the confirm panel", () => {
  it("explains the exact count, takes focus, and Keep employees closes without a request", () => {
    mount(batch({ created: 1 }));
    fireEvent.click(screen.getByRole("button", { name: "Undo import" }));
    const panel = screen.getByRole("group", { name: "Confirm removal" });
    expect(document.activeElement).toBe(panel);
    expect(
      screen.getByText(
        /All 1 employee added through this import will be removed from your company/,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Any invitation SMS already sent cannot be taken back/),
    ).toBeInTheDocument();

    fireEvent.click(within(panel).getByRole("button", { name: "Keep employees" }));
    expect(screen.queryByRole("group", { name: "Confirm removal" })).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Undo import" }));
    expect(sentRequests()).toHaveLength(0);
  });

  it("uses the plural for more than one employee", () => {
    mount(batch({ created: 3 }));
    fireEvent.click(screen.getByRole("button", { name: "Undo import" }));
    expect(
      screen.getByText(/All 3 employees added through this import will be removed/),
    ).toBeInTheDocument();
  });
});

describe("UndoImportSection: confirming and refusals", () => {
  it("posts the undo with an idempotency key, locks while busy, and announces the reversal", async () => {
    let release: (response: Response) => void = () => undefined;
    setRespond(
      () =>
        new Promise<Response>((resolve) => {
          release = resolve;
        }),
    );
    let undone = 0;
    mount(batch(), () => {
      undone += 1;
    });
    openAndConfirm();

    const panel = screen.getByRole("group", { name: "Confirm removal" });
    const busyButton = within(panel).getByRole("button", { name: "Reversing import…" });
    expect(busyButton).toBeDisabled();
    expect(within(panel).getByRole("button", { name: "Keep employees" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Undo import" })).toBeDisabled();

    release(jsonResponse({ batchId: "b-1", removed: 2 }));
    expect(
      await screen.findByText(
        "This import has been reversed. All employees added through it have been removed.",
      ),
    ).toBeInTheDocument();
    expect(undone).toBe(1);
    const [call] = undoRequests();
    expect(call.method).toBe("POST");
    expect(call.url).toBe("https://api.test.example/api/v1/members/import/batches/b-1/undo");
    expect(call.headers.get("Authorization")).toBe("Bearer tok-1");
    expect(call.headers.get("X-Idempotency-Key")).toBeTruthy();
    expect(call.body).toBeUndefined();
  });

  it("an already-undone reply reloads the batch and shows the reversal note", async () => {
    setRespond(() => apiError(409, "IMPORT_ALREADY_UNDONE"));
    let undone = 0;
    mount(batch(), () => {
      undone += 1;
    });
    openAndConfirm();
    expect(await screen.findByText(/This import has been reversed/)).toBeInTheDocument();
    expect(undone).toBe(1);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("a blocked refusal names the people in use and keeps the key for the next attempt", async () => {
    setRespond(() =>
      apiError(409, "IMPORT_UNDO_BLOCKED", {
        blockers: [
          { name: "Asha Rao", reason: "Signed in" },
          { name: "Bhim Sen", reason: "Has a job" },
        ],
      }),
    );
    let undone = 0;
    const view = mount(batch(), () => {
      undone += 1;
    });
    openAndConfirm();

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(
      "These employees are already using Fenzit, so this import cannot be reversed. No changes were made.",
    );
    expect(
      screen.getByText(
        "Cannot undo because these employees are already using Fenzit: Asha Rao, Bhim Sen",
      ),
    ).toBeInTheDocument();
    expect(undone).toBe(0);
    expect(screen.queryByRole("group", { name: "Confirm removal" })).toBeNull();
    expect(screen.getByRole("button", { name: "Undo import" })).toBeEnabled();

    openAndConfirm();
    await waitFor(() => expect(undoRequests()).toHaveLength(2));
    expect(undoRequests()[1].headers.get("X-Idempotency-Key")).toBe(
      undoRequests()[0].headers.get("X-Idempotency-Key"),
    );
    view.unmount();
  });

  it("a server failure shows its mapped sentence and does not say the batch was reversed", async () => {
    setRespond(() => apiError(500, "INTERNAL_ERROR"));
    let undone = 0;
    mount(batch(), () => {
      undone += 1;
    });
    openAndConfirm();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Something went wrong. Please try again in a few moments.",
    );
    expect(screen.queryByText(/Cannot undo because/)).toBeNull();
    expect(screen.queryByText(/This import has been reversed/)).toBeNull();
    expect(undone).toBe(0);
  });

  it("puts focus back on the re-enabled Undo import button after a blocked refusal", async () => {
    setRespond(() =>
      apiError(409, "IMPORT_UNDO_BLOCKED", {
        blockers: [{ name: "Asha Rao", reason: "Signed in" }],
      }),
    );
    mount();
    openAndConfirm();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "These employees are already using Fenzit, so this import cannot be reversed. No changes were made.",
    );

    const opener = screen.getByRole("button", { name: "Undo import" });
    await waitFor(() => {
      expect(opener).toBeEnabled();
      expect(document.activeElement).toBe(opener);
    });
  });
});
