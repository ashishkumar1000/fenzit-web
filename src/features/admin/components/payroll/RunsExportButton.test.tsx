import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { writeSession } from "../../../../services/session";
import {
  clearApiBase,
  installFetchMock,
  jsonResponse,
  restoreFetchMock,
  sentRequests,
  setRespond,
  useApiBase,
} from "../../../../testing/fetchMock";
import { RunsExportButton } from "./RunsExportButton";

// The month card's "Download Excel": one GET for the month's salary workbook,
// the browser's own download, and an inline line when the file could not be
// made. The figure side of this button is the BE's file; what is pinned here
// is the wire contract (month, token), the filename the owner saves under, and
// every refusal reading in plain English — never a toast, never a saved junk
// file.

const EXPORT = "/payroll/payslips/export";
const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

/** What the browser was asked to save, captured instead of downloaded. */
let downloads: Array<{ name: string; href: string }> = [];
const realAnchorClick = HTMLAnchorElement.prototype.click;

function fileResponse(
  options: { disposition?: string | null; contentType?: string } = {},
): Response {
  const headers = new Headers();
  headers.set("content-type", options.contentType ?? XLSX_MIME);
  if (options.disposition !== null) {
    headers.set(
      "content-disposition",
      options.disposition ?? 'attachment; filename="salary-november-2026.xlsx"',
    );
  }
  // The ZIP local-file header every .xlsx starts with — enough to be a body.
  return new Response(new Uint8Array([0x50, 0x4b, 0x03, 0x04]), { status: 200, headers });
}

function download() {
  return screen.getByRole("button", { name: /Download Excel|Preparing/ });
}

function errorLine(): HTMLElement | null {
  return screen.queryByRole("alert");
}

beforeAll(() => {
  useApiBase();
});

afterAll(() => {
  clearApiBase();
});

beforeEach(() => {
  downloads = [];
  installFetchMock();
  writeSession({ token: "tok-owner", name: "Owner" });
  // happy-dom cannot resolve a blob: URL; the stub records the hand-off and
  // answers without navigating.
  URL.createObjectURL = (() => "blob:stub") as typeof URL.createObjectURL;
  URL.revokeObjectURL = (() => {}) as typeof URL.revokeObjectURL;
  HTMLAnchorElement.prototype.click = function click(this: HTMLAnchorElement) {
    downloads.push({ name: this.download, href: this.href });
  };
});

afterEach(() => {
  restoreFetchMock();
  window.localStorage.clear();
  HTMLAnchorElement.prototype.click = realAnchorClick;
  cleanup();
});

describe("Download Excel: the month's salary workbook", () => {
  it("asks for the month with the owner's token and saves the file the BE named", async () => {
    setRespond(() => fileResponse());
    render(<RunsExportButton month="2026-11" />);

    fireEvent.click(download());

    await waitFor(() => expect(downloads).toHaveLength(1));
    expect(downloads[0]).toEqual({ name: "salary-november-2026.xlsx", href: "blob:stub" });
    const sent = sentRequests().at(-1);
    expect(sent?.method).toBe("GET");
    expect(new URL(sent?.url ?? "").searchParams.get("month")).toBe("2026-11");
    expect(sent?.headers.get("Authorization")).toBe("Bearer tok-owner");
    // The button comes back and says nothing: the download was the result.
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Download Excel" })).toBeTruthy(),
    );
    expect(errorLine()).toBeNull();
  });

  it("falls back to salary-<month>.xlsx when the response names no file", async () => {
    setRespond(() => fileResponse({ disposition: "attachment" }));
    render(<RunsExportButton month="2026-11" />);

    fireEvent.click(download());

    await waitFor(() => expect(downloads).toHaveLength(1));
    expect(downloads[0]?.name).toBe("salary-2026-11.xlsx");
  });

  it("says the month has no payslips yet on a 404", async () => {
    setRespond(() => jsonResponse({ error_code: "RESOURCE_NOT_FOUND" }, 404));
    render(<RunsExportButton month="2026-11" />);

    fireEvent.click(download());

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "This month has no payslips yet. Calculate salary first.",
    );
    expect(downloads).toHaveLength(0);
    // The button stays usable: the next month's calculation can be retried.
    expect(screen.getByRole("button", { name: "Download Excel" })).toBeEnabled();
  });

  it("refuses a 200 that is not an Excel file instead of saving junk", async () => {
    setRespond(() => fileResponse({ contentType: "text/html" }));
    render(<RunsExportButton month="2026-11" />);

    fireEvent.click(download());

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "We could not download the salary file. Please try again.",
    );
    expect(downloads).toHaveLength(0);
  });

  it("names an empty 200 as a failed file, never as a save", async () => {
    setRespond(() => {
      const headers = new Headers({ "content-type": XLSX_MIME });
      return new Response(new Uint8Array(), { status: 200, headers });
    });
    render(<RunsExportButton month="2026-11" />);

    fireEvent.click(download());

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "We could not download the salary file. Please try again.",
    );
    expect(downloads).toHaveLength(0);
  });

  it("does not reach the wire as `Bearer ` once the session is gone", async () => {
    window.localStorage.clear();
    render(<RunsExportButton month="2026-11" />);

    fireEvent.click(download());

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Your session has expired. Please sign in again.",
    );
    expect(sentRequests()).toHaveLength(0);
  });

  it("sends one request for a double click, and keeps the second press quiet", async () => {
    // A holder, not a bare `let`: TypeScript narrows a reassigned-in-closure
    // variable to its initial value and calls the result uncallable.
    const pending: { release: ((response: Response) => void) | null } = { release: null };
    setRespond(
      () =>
        new Promise<Response>((resolve) => {
          pending.release = resolve;
        }),
    );
    render(<RunsExportButton month="2026-11" />);

    fireEvent.click(download());
    fireEvent.click(download());

    expect(await screen.findByRole("button", { name: "Preparing…" })).toBeDisabled();
    expect(sentRequests().filter((request) => request.url.includes(EXPORT))).toHaveLength(1);

    pending.release?.(fileResponse());
    await waitFor(() => expect(downloads).toHaveLength(1));
  });
});

describe("Download Excel: remaining failure readings", () => {
  it("maps a 422 refusal to the file-build line", async () => {
    setRespond(() => jsonResponse({ error_code: "VALIDATION_ERROR" }, 422));
    render(<RunsExportButton month="2026-11" />);
    fireEvent.click(download());
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "We could not build the file for this month. Please try again.",
    );
    expect(downloads).toHaveLength(0);
  });

  it("maps a 500 through the shared server copy", async () => {
    setRespond(() => jsonResponse({ error_code: "INTERNAL_ERROR" }, 500));
    render(<RunsExportButton month="2026-11" />);
    fireEvent.click(download());
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Something went wrong. Please try again in a few moments.",
    );
  });

  it("says the browser blocked the download when saving the blob throws", async () => {
    setRespond(() => fileResponse());
    URL.createObjectURL = (() => {
      throw new Error("blocked");
    }) as typeof URL.createObjectURL;
    render(<RunsExportButton month="2026-11" />);
    fireEvent.click(download());
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Your browser blocked the download. Please try again.",
    );
    expect(downloads).toHaveLength(0);
  });
});
