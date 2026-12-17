import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, jest } from "bun:test";
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import {
  EXISTING_DUMMY,
  PAGE_WAIT,
  XLSX_MIME,
  pickFile,
  renderUploadPage,
  sheetFile,
  stubShowModal,
  uploadData,
} from "./adminHolidayUploadTestSupport";
import {
  clearApiBase,
  installFetchMock,
  jsonResponse,
  restoreFetchMock,
  sentRequests,
  setRespond,
  useApiBase,
} from "../testing/fetchMock";

/**
 * The bulk-upload page's download, session and file guards: the template
 * downloads under the auth header with a dated filename, a vanished session
 * fails honestly, and files are rejected (or accepted on drop) before any
 * backend call. Confirm-popup warnings live in the sibling confirm test.
 */

const DATA = uploadData([EXISTING_DUMMY], {
  offices: [{ officeId: "o-1", name: "Head Office", staffCount: 12 }],
});

const realCreateUrl = URL.createObjectURL;
const realRevokeUrl = URL.revokeObjectURL;
const realAnchorClick = HTMLAnchorElement.prototype.click;
let downloads: Array<{ blob: Blob; download: string; href: string }> = [];
let revokedUrls: string[] = [];
let currentBlob: Blob = new Blob();
let restoreShowModal = (): void => undefined;

beforeAll(() => {
  useApiBase();
});

afterAll(() => {
  clearApiBase();
});

beforeEach(() => {
  installFetchMock();
  jest.setSystemTime(new Date("2026-06-15T06:30:00Z"));
  downloads = [];
  revokedUrls = [];
  restoreShowModal = stubShowModal();
  currentBlob = new Blob();
  URL.createObjectURL = ((blob: Blob) => {
    currentBlob = blob;
    return "blob:template-sheet";
  }) as typeof URL.createObjectURL;
  URL.revokeObjectURL = ((url: string) => {
    revokedUrls.push(url);
  }) as typeof URL.revokeObjectURL;
  HTMLAnchorElement.prototype.click = function click(this: HTMLAnchorElement) {
    downloads.push({ blob: currentBlob, download: this.download, href: this.href });
  };
});

afterEach(() => {
  restoreFetchMock();
  jest.useRealTimers();
  restoreShowModal();
  URL.createObjectURL = realCreateUrl;
  URL.revokeObjectURL = realRevokeUrl;
  HTMLAnchorElement.prototype.click = realAnchorClick;
  window.localStorage.clear();
  cleanup();
});

describe("AdminHolidayUploadPage: download and session guards", () => {
  it("downloads the template with the auth header, dated filename and Preparing state", async () => {
    let resolveDownload: (response: Response) => void = () => undefined;
    const pending = new Promise<Response>((resolve) => {
      resolveDownload = resolve;
    });
    setRespond((url) =>
      url.endsWith("/attendance/holidays/bulk-template")
        ? pending
        : jsonResponse({ message: "unexpected" }, 500),
    );
    renderUploadPage(DATA);
    await screen.findByText("Add Many Holidays at Once", {}, PAGE_WAIT);
    expect(screen.getByText("Includes 1 holidays · .XLSX format")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Download Excel Sheet/ }));
    const preparing = await screen.findByRole("button", { name: "Preparing…" });
    expect(preparing).toBeDisabled();
    fireEvent.click(preparing);
    expect(sentRequests()).toHaveLength(1);
    const request = sentRequests()[0];
    expect(request.method).toBe("GET");
    expect(request.url).toBe("https://api.test.example/api/v1/attendance/holidays/bulk-template");
    expect(request.headers.get("Authorization")).toBe("Bearer tok-1");
    expect(request.headers.get("Accept")).toBe(XLSX_MIME);

    resolveDownload(
      new Response(new Blob(["xlsx bytes"], { type: XLSX_MIME }), {
        status: 200,
        headers: { "Content-Type": XLSX_MIME },
      }),
    );
    await waitFor(() =>
      expect(screen.getByRole("button", { name: /Download Excel Sheet/ })).toBeEnabled(),
    );
    expect(downloads).toHaveLength(1);
    expect(downloads[0].download).toBe("fenzit-holidays-2026-06-15.xlsx");
    expect(downloads[0].href).toBe("blob:template-sheet");
    expect(revokedUrls).toEqual(["blob:template-sheet"]);
    expect(downloads[0].blob.type).toContain("spreadsheetml.sheet");
    expect(sentRequests().some((r) => r.url.endsWith("/attendance/holidays/bulk"))).toBe(false);
  });

  it("shows the failure card when the template cannot be downloaded and Try again resets", async () => {
    setRespond((url) =>
      url.endsWith("/attendance/holidays/bulk-template")
        ? jsonResponse({ message: "boom" }, 500)
        : jsonResponse({ message: "unexpected" }, 500),
    );
    renderUploadPage(DATA);
    await screen.findByText("Add Many Holidays at Once", {}, PAGE_WAIT);

    fireEvent.click(screen.getByRole("button", { name: /Download Excel Sheet/ }));
    const alert = await screen.findByRole("alert", {}, PAGE_WAIT);
    expect(alert).toHaveTextContent(
      "The sheet could not be downloaded. Check your connection and try again.",
    );
    expect(downloads).toHaveLength(0);

    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(
      await screen.findByText(/Drag and drop your completed Excel sheet here/, {}, PAGE_WAIT),
    ).toBeInTheDocument();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("refuses download and upload when the session vanished mid-view, with no network call", async () => {
    setRespond(() => {
      throw new TypeError("no request expected");
    });
    renderUploadPage(DATA, { session: false });
    await screen.findByText("Add Many Holidays at Once", {}, PAGE_WAIT);

    fireEvent.click(screen.getByRole("button", { name: /Download Excel Sheet/ }));
    const expired = await screen.findByRole("alert", {}, PAGE_WAIT);
    expect(expired).toHaveTextContent("Session expired — reload the page to sign in again.");
    expect(sentRequests()).toHaveLength(0);
    expect(downloads).toHaveLength(0);

    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await screen.findByText(/Drag and drop your completed Excel sheet here/, {}, PAGE_WAIT);
    pickFile(await sheetFile([["2026-12-25", "Christmas"]]));
    const uploadExpired = await screen.findByRole("alert", {}, PAGE_WAIT);
    expect(uploadExpired).toHaveTextContent("Session expired — reload the page to sign in again.");
    expect(sentRequests()).toHaveLength(0);
  });
});

describe("AdminHolidayUploadPage: file guards and the dropzone", () => {
  it("rejects a file over 10MB before parsing or uploading", async () => {
    setRespond(() => {
      throw new TypeError("no request expected");
    });
    renderUploadPage(DATA);
    await screen.findByText("Add Many Holidays at Once", {}, PAGE_WAIT);

    pickFile(new File([new Uint8Array(10 * 1024 * 1024 + 1)], "huge.xlsx"));
    const alert = await screen.findByRole("alert", {}, PAGE_WAIT);
    expect(alert).toHaveTextContent(
      "That file is over 10MB. Split the sheet — upload the newest rows first.",
    );
    expect(sentRequests()).toHaveLength(0);
  });

  it("accepts a file at exactly the 10MB ceiling and sends it to the parser", async () => {
    setRespond(() => {
      throw new TypeError("no request expected");
    });
    renderUploadPage(DATA);
    await screen.findByText("Add Many Holidays at Once", {}, PAGE_WAIT);

    pickFile(new File([new Uint8Array(10 * 1024 * 1024)], "exact.xlsx"));
    const alert = await screen.findByRole("alert", {}, PAGE_WAIT);
    expect(alert).not.toHaveTextContent("That file is over 10MB");
    expect(alert).toHaveTextContent("Nothing was changed — 1 row needs fixing:");
    expect(alert).toHaveTextContent("not a valid workbook");
    expect(sentRequests()).toHaveLength(0);
  });

  it("reports a header-only sheet as empty and Upload a fixed sheet returns to the dropzone", async () => {
    setRespond(() => {
      throw new TypeError("no request expected");
    });
    renderUploadPage(DATA);
    await screen.findByText("Add Many Holidays at Once", {}, PAGE_WAIT);

    pickFile(await sheetFile([]));
    const alert = await screen.findByRole("alert", {}, PAGE_WAIT);
    expect(alert).toHaveTextContent("Nothing was changed — 1 row needs fixing:");
    expect(alert).toHaveTextContent(
      "The sheet has no holidays on it. Add the new holidays below the pre-filled rows, or pick the sheet you downloaded from this page.",
    );
    expect(screen.getByText("—")).toBeInTheDocument();
    expect(sentRequests()).toHaveLength(0);

    fireEvent.click(screen.getByRole("button", { name: "Upload a fixed sheet" }));
    expect(
      await screen.findByText(/Drag and drop your completed Excel sheet here/, {}, PAGE_WAIT),
    ).toBeInTheDocument();
  });

  it("accepts a dropped xlsx file and opens the confirm popup without uploading yet", async () => {
    setRespond(() => {
      throw new TypeError("no request expected");
    });
    renderUploadPage(DATA);
    await screen.findByText("Add Many Holidays at Once", {}, PAGE_WAIT);

    const dropzone = screen
      .getByText(/Drag and drop your completed Excel sheet here/)
      .closest("label") as HTMLElement;
    const over = new Event("dragover", { bubbles: true, cancelable: true });
    fireEvent(dropzone, over);
    expect(over.defaultPrevented).toBe(true);
    fireEvent.dragLeave(dropzone);
    const file = await sheetFile([["2026-12-25", "Christmas"]]);
    const drop = new Event("drop", { bubbles: true, cancelable: true });
    Object.defineProperty(drop, "dataTransfer", { value: { files: [file] } });
    fireEvent(dropzone, drop);
    expect(drop.defaultPrevented).toBe(true);

    expect(
      await screen.findByRole("heading", { name: "Add 1 holiday to the calendar?" }, PAGE_WAIT),
    ).toBeInTheDocument();
    expect(sentRequests()).toHaveLength(0);
  });
});
