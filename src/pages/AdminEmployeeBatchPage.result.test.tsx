import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { routes } from "../app/routes";
import { clearSession, writeSession } from "../services/session";
import type { BatchStatusView } from "../features/admin/employeeImport/employeeImportApi";
import {
  clearApiBase,
  installFetchMock,
  jsonResponse,
  restoreFetchMock,
  sentRequests,
  setRespond,
  useApiBase,
} from "../testing/fetchMock";

// The batch page once the import has finished: a failed-rows download that
// works or says why it did not, and a reversed import that says so plainly
// instead of looking like a fresh success.

const ID = "11111111-1111-4111-8111-111111111111";
const BATCH_URL = `/api/v1/members/import/batches/${ID}`;
const XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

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

function batch(over: Partial<BatchStatusView> = {}): BatchStatusView {
  return {
    batchId: ID,
    status: "done",
    fileName: "team.xlsx",
    inviteMode: "later",
    total: 2,
    created: 1,
    failed: 1,
    skipped: 0,
    finishedAt: "2026-11-30T10:00:00.000Z",
    rows: [
      { rowNumber: 2, name: "Asha Rao", status: "created", issue: null, smsStatus: null },
      {
        rowNumber: 3,
        name: "Bhim Sen",
        status: "failed",
        issue: "Could not save this employee.",
        smsStatus: null,
      },
    ],
    ...over,
  };
}

function serve(b: BatchStatusView, failedRows: () => Response | Promise<Response>) {
  setRespond((url) => {
    if (url.endsWith("/api/v1/users/me")) return jsonResponse(OWNER);
    if (url.endsWith("/api/v1/attendance/leave/summary")) {
      return jsonResponse({ counts: { pending: 0 } });
    }
    if (url.endsWith(BATCH_URL)) return jsonResponse(b);
    if (url.endsWith(`${BATCH_URL}/failed-rows.xlsx`)) return failedRows();
    return jsonResponse({});
  });
}

function renderBatch(): void {
  const router = createMemoryRouter(routes, {
    initialEntries: [`/admin/company/employees/import/${ID}`],
  });
  render(<RouterProvider router={router} />);
}

beforeAll(() => useApiBase());
afterAll(() => clearApiBase());
beforeEach(() => {
  installFetchMock();
  writeSession({ token: "tok-1", name: "Ravi" });
});
afterEach(() => {
  restoreFetchMock();
  clearSession();
  window.localStorage.clear();
});

describe("AdminEmployeeBatchPage: downloading failed employees", () => {
  it("downloads the batch's failed-rows workbook from the server with the token", async () => {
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
      return "blob:failed";
    };
    URL.revokeObjectURL = () => undefined;
    try {
      let release: (response: Response) => void = () => undefined;
      serve(
        batch(),
        () =>
          new Promise<Response>((resolve) => {
            release = resolve;
          }),
      );
      renderBatch();
      await screen.findByRole("heading", { name: "Employees added successfully" });

      fireEvent.click(screen.getByRole("button", { name: "Download failed employees" }));
      expect(screen.getByRole("button", { name: "Preparing…" })).toBeDisabled();
      release(
        new Response(new Blob(["failed"]), {
          status: 200,
          headers: { "Content-Type": XLSX },
        }),
      );
      await waitFor(() => expect(names).toEqual(["fenzit-employees-failed-rows.xlsx"]));
      expect(await blobs[0].text()).toBe("failed");
      const read = sentRequests().find((r) => r.url.endsWith(`${BATCH_URL}/failed-rows.xlsx`));
      expect(read?.method).toBe("GET");
      expect(read?.headers.get("Authorization")).toBe("Bearer tok-1");
      expect(screen.getByRole("button", { name: "Download failed employees" })).toBeEnabled();
    } finally {
      document.removeEventListener("click", listener, { capture: true });
      URL.createObjectURL = realCreate;
      URL.revokeObjectURL = realRevoke;
    }
  });

  it("a failed download shows a mapped notice and lets the owner try again", async () => {
    serve(batch(), () => jsonResponse({ error_code: "INTERNAL_ERROR", message: "boom" }, 500));
    renderBatch();
    await screen.findByRole("heading", { name: "Employees added successfully" });

    fireEvent.click(screen.getByRole("button", { name: "Download failed employees" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Something went wrong. Please try again in a few moments.",
    );
    expect(screen.getByRole("button", { name: "Download failed employees" })).toBeEnabled();
  });
});

describe("AdminEmployeeBatchPage: a reversed import", () => {
  it("says the import was reversed and offers neither view-employees nor undo", async () => {
    serve(
      batch({
        status: "undone",
        total: 1,
        created: 1,
        failed: 0,
        skipped: 0,
        rows: [],
      }),
      () => jsonResponse({}, 404),
    );
    renderBatch();
    expect(
      await screen.findByRole("heading", { level: 1, name: "Import reversed" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "1 employee was added before the import was reversed." }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "This import has been reversed. All employees added through it have been removed.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Undo import" })).toBeNull();
    expect(screen.queryByRole("link", { name: /View 1 employee/ })).toBeNull();
    expect(screen.getByRole("link", { name: "Import another file" })).toHaveAttribute(
      "href",
      "/admin/company/employees/import",
    );
  });
});
