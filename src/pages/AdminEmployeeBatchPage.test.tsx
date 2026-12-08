import { afterAll, afterEach, beforeAll, describe, expect, it } from "bun:test";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { routes } from "../app/routes";
import { clearSession, readSession, writeSession } from "../services/session";
import type { BatchRow, BatchStatusView } from "../features/admin/employeeImport/employeeImportApi";
import {
  clearApiBase,
  installFetchMock,
  jsonResponse,
  restoreFetchMock,
  sentRequests,
  setRespond,
  useApiBase,
} from "../testing/fetchMock";

// The batch page while the import runs (story 9): the poll stops for a hidden
// tab or a lost connection and resumes without a reload, a dead token sends the
// owner back to sign in, and a batch stopped by the server says so in the
// result rather than pretending it finished. The result's layout and the undo
// panel have their own component tests.

const ID = "11111111-1111-4111-8111-111111111111";
const BATCH_URL = `/api/v1/members/import/batches/${ID}`;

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

function setOnline(value: boolean): void {
  Object.defineProperty(navigator, "onLine", { value, configurable: true });
}

function setHidden(value: boolean): void {
  Object.defineProperty(document, "hidden", { value, configurable: true });
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function apiError(status: number, code: string): Response {
  return new Response(JSON.stringify({ error_code: code, message: code }), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function batch(overrides: Partial<BatchStatusView> = {}): BatchStatusView {
  return {
    batchId: ID,
    status: "running",
    fileName: "team.xlsx",
    inviteMode: "now",
    total: 2,
    created: 0,
    failed: 0,
    skipped: 0,
    finishedAt: null,
    rows: [],
    ...overrides,
  };
}

function batchRow(rowNumber: number, status: BatchRow["status"], issue: string | null = null) {
  return { rowNumber, name: `Person ${rowNumber}`, status, issue, smsStatus: null };
}

/** Answers the loader first, then every poll, from `answer(callNumber)`. */
function serveBatch(answer: (call: number) => Response): void {
  let calls = 0;
  setRespond((url) => {
    if (url.endsWith("/api/v1/users/me")) return jsonResponse(OWNER);
    if (url.endsWith("/api/v1/attendance/leave/summary")) {
      return jsonResponse({ counts: { pending: 0 } });
    }
    if (url.endsWith(BATCH_URL)) {
      calls += 1;
      return answer(calls);
    }
    return jsonResponse({});
  });
}

function batchCalls(): number {
  return sentRequests().filter((r) => r.url.endsWith(BATCH_URL)).length;
}

function renderBatch(id = ID): ReturnType<typeof createMemoryRouter> {
  const router = createMemoryRouter(routes, {
    initialEntries: [`/admin/company/employees/import/${id}`],
  });
  render(<RouterProvider router={router} />);
  return router;
}

beforeAll(() => {
  useApiBase();
});

afterAll(() => {
  clearApiBase();
});

afterEach(() => {
  restoreFetchMock();
  clearSession();
  window.localStorage.clear();
  setOnline(true);
  setHidden(false);
});

function start(): void {
  installFetchMock();
  writeSession({ token: "tok-1", name: "Ravi" });
}

describe("AdminEmployeeBatchPage: a stopped import", () => {
  it("says the import stopped and what to do with the rest of the sheet", async () => {
    start();
    serveBatch(() =>
      jsonResponse(
        batch({
          status: "interrupted",
          created: 1,
          failed: 1,
          rows: [batchRow(2, "created"), batchRow(3, "failed", "That mobile number is not right.")],
        }),
      ),
    );
    renderBatch();

    expect(await screen.findByRole("heading", { name: "The import stopped" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Import stopped" })).toBeInTheDocument();
    expect(screen.getByText(/1 employee was added/)).toBeInTheDocument();
    expect(
      screen.getByText(/correct the remaining details in your original Excel file/),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Download failed employees" })).toBeEnabled();
  });
});

describe("AdminEmployeeBatchPage: a loader that cannot show the batch", () => {
  function art(): SVGElement {
    const drawing = document.querySelector('svg[focusable="false"]');
    if (!(drawing instanceof SVGElement)) throw new Error("the import batch drawing is missing");
    return drawing;
  }

  it("a malformed id is not found without asking the server", async () => {
    start();
    serveBatch(() => jsonResponse(batch()));
    renderBatch("not-a-batch-id");

    expect(
      await screen.findByRole("heading", { level: 1, name: "Import not found" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/We could not find this import/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to import" })).toBeInTheDocument();
    expect(batchCalls()).toBe(0);
  });

  it("a missing batch is drawn, quietly, above the sentence it explains", async () => {
    start();
    serveBatch(() => jsonResponse(batch()));
    renderBatch("not-a-batch-id");
    const message = await screen.findByText(/We could not find this import/);

    // Decorative only: drawn, but skipped by assistive tech. The sentence
    // stays the first thing read, and there is no retry for a bad address.
    const drawing = art();
    expect(drawing).not.toBeNull();
    expect(drawing.getAttribute("aria-hidden")).toBe("true");
    expect(drawing.getAttribute("focusable")).toBe("false");
    expect(
      drawing.compareDocumentPosition(message) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(screen.queryByRole("button", { name: /try again/i })).toBeNull();
  });

  it("a failed read says so and offers the way back", async () => {
    start();
    serveBatch(() => apiError(500, "INTERNAL_ERROR"));
    renderBatch();

    expect(
      await screen.findByRole("heading", { level: 1, name: "Import unavailable" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/We could not load the import details/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to import" })).toBeInTheDocument();
  });

  it("a failed read draws the same scene, decorative, with an in-place retry", async () => {
    start();
    serveBatch(() => apiError(500, "INTERNAL_ERROR"));
    renderBatch();
    await screen.findByText(/We could not load the import details/);

    const drawing = art();
    expect(drawing).not.toBeNull();
    expect(drawing.getAttribute("aria-hidden")).toBe("true");
    expect(drawing.getAttribute("focusable")).toBe("false");
    expect(screen.getByRole("button", { name: "Try again" })).toBeEnabled();
  });

  it("Try again re-runs the loader and brings the batch back without a reload", async () => {
    start();
    serveBatch((call) =>
      call === 1
        ? apiError(500, "INTERNAL_ERROR")
        : jsonResponse(
            batch({
              status: "done",
              created: 1,
              total: 1,
              finishedAt: "2026-11-30T10:00:00.000Z",
              rows: [batchRow(2, "created")],
            }),
          ),
    );
    renderBatch();
    await screen.findByText(/We could not load the import details/);

    fireEvent.click(screen.getByRole("button", { name: "Try again" }));

    expect(
      await screen.findByRole("heading", { name: "Employees added successfully" }),
    ).toBeInTheDocument();
    expect(batchCalls()).toBe(2);
    // The retry button unmounted; focus lands on the batch heading.
    expect(document.activeElement?.id).toBe("import-batch-title");
  });
});

describe("AdminEmployeeBatchPage: a dead session while polling", () => {
  it("sends the owner to sign in and clears the session", async () => {
    start();
    serveBatch((call) => (call === 1 ? jsonResponse(batch()) : apiError(401, "UNAUTHORIZED")));
    const router = renderBatch();
    await screen.findByRole("heading", { name: "Adding employees" });

    await waitFor(() => expect(router.state.location.pathname).toBe("/login"), { timeout: 4000 });
    expect(readSession()).toBeNull();
  }, 10_000);
});

describe("AdminEmployeeBatchPage: the poll's rhythm", () => {
  it("keeps polling a running batch and stops once it is done", async () => {
    start();
    serveBatch((call) => {
      if (call === 1) return jsonResponse(batch());
      if (call === 2) {
        return jsonResponse(batch({ created: 1, total: 1, rows: [batchRow(2, "created")] }));
      }
      return jsonResponse(
        batch({
          status: "done",
          created: 1,
          total: 1,
          finishedAt: "2026-11-30T10:00:00.000Z",
          rows: [batchRow(2, "created")],
        }),
      );
    });
    renderBatch();
    await screen.findByRole("heading", { name: "Adding employees" });

    expect(
      await screen.findByRole(
        "heading",
        { name: "Employees added successfully" },
        { timeout: 5000 },
      ),
    ).toBeInTheDocument();
    expect(batchCalls()).toBe(3);

    // A finished batch must not keep the poll alive.
    await sleep(2000);
    expect(batchCalls()).toBe(3);
  }, 12_000);
});

describe("AdminEmployeeBatchPage: a poll that cannot get through", () => {
  it("says the check failed, quietly drawn, and the retry brings progress back", async () => {
    start();
    serveBatch((call) => {
      if (call === 1) return jsonResponse(batch());
      if (call < 5) return apiError(500, "INTERNAL_ERROR");
      return jsonResponse(
        batch({
          status: "done",
          created: 1,
          total: 1,
          finishedAt: "2026-11-30T10:00:00.000Z",
          rows: [batchRow(2, "created")],
        }),
      );
    });
    renderBatch();
    await screen.findByRole("heading", { name: "Adding employees" });

    // Three bad polls in a row: the check's failure is said, not the import's.
    const sentence = await screen.findByRole("alert", undefined, { timeout: 8000 });
    expect(sentence).toHaveTextContent("Something went wrong. Please try again in a few moments.");

    // The small drawing is decorative and sits after the sentence it softens.
    const drawing = document.querySelector('svg[focusable="false"]');
    expect(drawing).not.toBeNull();
    expect(drawing?.getAttribute("aria-hidden")).toBe("true");
    expect(
      sentence.compareDocumentPosition(drawing!) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Try again" }));

    expect(
      await screen.findByRole(
        "heading",
        { name: "Employees added successfully" },
        { timeout: 5000 },
      ),
    ).toBeInTheDocument();
    expect(batchCalls()).toBe(5);
  }, 12_000);

  it("a 404 ends the check with the way back instead of a retry that would loop", async () => {
    start();
    serveBatch((call) =>
      call === 1 ? jsonResponse(batch()) : apiError(404, "RESOURCE_NOT_FOUND"),
    );
    renderBatch();
    await screen.findByRole("heading", { name: "Adding employees" });

    // The import is genuinely gone: one more poll says so, and there is no
    // Try again to press, because a retry cannot bring it back.
    const sentence = await screen.findByRole("alert", undefined, { timeout: 5000 });
    expect(sentence).toHaveTextContent(
      "We could not find this information. It may have been removed.",
    );
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
    expect(screen.getByRole("link", { name: "Back to import" })).toHaveAttribute(
      "href",
      "/admin/company/employees/import",
    );
  }, 12_000);
});

describe("AdminEmployeeBatchPage: polling pauses", () => {
  it("does not poll while the browser is offline and resumes when it returns", async () => {
    start();
    serveBatch(() => jsonResponse(batch()));
    setOnline(false);
    renderBatch();
    await screen.findByRole("heading", { name: "Adding employees" });

    // The loader's read is the only call: an online page would have polled at 1.5 s.
    await sleep(3_100);
    expect(batchCalls()).toBe(1);

    setOnline(true);
    act(() => {
      window.dispatchEvent(new Event("online"));
    });
    await waitFor(() => expect(batchCalls()).toBe(2), { timeout: 3000 });
  }, 10_000);

  it("does not poll while the tab is hidden and catches up when it is shown", async () => {
    start();
    serveBatch(() => jsonResponse(batch()));
    setHidden(true);
    renderBatch();
    await screen.findByRole("heading", { name: "Adding employees" });

    await sleep(3_100);
    expect(batchCalls()).toBe(1);

    setHidden(false);
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await waitFor(() => expect(batchCalls()).toBe(2), { timeout: 2000 });
  }, 10_000);
});
