import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import {
  EXISTING_CHRISTMAS,
  EXISTING_GANDHI,
  PAGE_WAIT,
  answerBulk,
  pickRows,
  renderUploadPage,
  stubShowModal,
  uploadData,
} from "./adminHolidayUploadTestSupport";
import {
  clearApiBase,
  installFetchMock,
  jsonResponse,
  restoreFetchMock,
  sentRequests,
  useApiBase,
} from "../testing/fetchMock";

/**
 * The bulk upload's confirm-button lock, Escape cancel and done card: the
 * dialog stays put while the request is in flight, Escape backs out with no
 * upload, and the success summary distinguishes renamed from same-name
 * updates before returning to an empty dropzone.
 */

let restoreShowModal = (): void => undefined;

beforeAll(() => {
  useApiBase();
});

afterAll(() => {
  clearApiBase();
});

beforeEach(() => {
  installFetchMock();
  restoreShowModal = stubShowModal();
});

afterEach(() => {
  restoreFetchMock();
  restoreShowModal();
  window.localStorage.clear();
  cleanup();
});

describe("AdminHolidayUploadPage: upload confirmation and done card", () => {
  it("lands the done card with renamed and same-name updates and resets on Upload another sheet", async () => {
    answerBulk(() =>
      jsonResponse({
        created: 0,
        updated: 2,
        skipped: 0,
        holidays: [],
        updates: [
          {
            id: "h-g",
            date: "2026-10-02",
            name: "Mahatma Gandhi Jayanti",
            description: null,
            scope: "all",
            officeIds: [],
          },
          {
            id: "h-c",
            date: "2026-12-25",
            name: "Christmas",
            description: "Winter break",
            scope: "all",
            officeIds: [],
          },
        ],
      }),
    );
    renderUploadPage(uploadData([EXISTING_GANDHI, EXISTING_CHRISTMAS]));
    await screen.findByText("Add Many Holidays at Once", {}, PAGE_WAIT);
    await pickRows([
      ["2026-10-02", "Mahatma Gandhi Jayanti", null, null],
      ["2026-12-25", "Christmas", "Winter break", null],
    ]);

    expect(
      await screen.findByRole("heading", { name: "Update 2 holidays?" }, PAGE_WAIT),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Update 2 holidays" }));

    const done = await screen.findByRole("status", {}, PAGE_WAIT);
    expect(done).toHaveTextContent("Updated 2 holidays");
    expect(done).not.toHaveTextContent("Added");
    expect(done).toHaveTextContent("2026-10-02");
    expect(done).toHaveTextContent("Gandhi Jayanti → Mahatma Gandhi Jayanti");
    expect(done).toHaveTextContent("2026-12-25");
    expect(done).toHaveTextContent("Christmas");
    expect(done).not.toHaveTextContent("Christmas → Christmas");
    expect(done).toHaveTextContent("Open the calendar →");
    expect(screen.getByRole("link", { name: "Open the calendar →" })).toHaveAttribute(
      "href",
      "/admin/company/holidays?year=2026",
    );

    fireEvent.click(screen.getByRole("button", { name: "Upload another sheet" }));
    expect(screen.queryByRole("status")).toBeNull();
    expect(
      await screen.findByText(/Drag and drop your completed Excel sheet here/, {}, PAGE_WAIT),
    ).toBeInTheDocument();
  });

  it("preserves the uploaded year in the done card's calendar link", async () => {
    answerBulk(() =>
      jsonResponse({
        created: 1,
        updated: 0,
        skipped: 0,
        holidays: [
          {
            id: "h-1",
            date: "2029-12-25",
            name: "Christmas 2029",
            description: null,
            scope: "all",
            officeIds: [],
          },
        ],
        updates: [],
      }),
    );
    renderUploadPage(uploadData([], { year: "2029" }));
    await screen.findByText("Add Many Holidays at Once", {}, PAGE_WAIT);
    await pickRows([["2029-12-25", "Christmas 2029", null, null]]);
    await screen.findByRole("heading", { name: "Add 1 holiday to the calendar?" }, PAGE_WAIT);
    fireEvent.click(screen.getByRole("button", { name: "Add 1 holiday" }));
    const done = await screen.findByRole("status", {}, PAGE_WAIT);
    expect(done).toHaveTextContent("Added 1 holiday");
    expect(screen.getByRole("link", { name: "Open the calendar →" })).toHaveAttribute(
      "href",
      "/admin/company/holidays?year=2029",
    );
  });

  it("Escape cancels the confirm popup without uploading", async () => {
    answerBulk(() => jsonResponse({}));
    renderUploadPage(uploadData([]));
    await screen.findByText("Add Many Holidays at Once", {}, PAGE_WAIT);
    await pickRows([["2026-12-25", "Christmas", null, null]]);
    await screen.findByRole("heading", { name: "Add 1 holiday to the calendar?" }, PAGE_WAIT);

    const dialog = screen.getByRole("dialog");
    const cancelEvent = new Event("cancel", { cancelable: true });
    fireEvent(dialog, cancelEvent);
    expect(cancelEvent.defaultPrevented).toBe(true);
    expect(screen.queryByRole("heading", { name: "Add 1 holiday to the calendar?" })).toBeNull();
    expect(sentRequests()).toHaveLength(0);
  });

  it("locks the confirm dialog with Saving… while the upload is in flight, then lands done", async () => {
    let resolveUpload: (response: Response) => void = () => undefined;
    const pending = new Promise<Response>((resolve) => {
      resolveUpload = resolve;
    });
    answerBulk(() => pending);
    renderUploadPage(uploadData([]));
    await screen.findByText("Add Many Holidays at Once", {}, PAGE_WAIT);
    await pickRows([["2026-12-25", "Christmas", null, null]]);
    await screen.findByRole("heading", { name: "Add 1 holiday to the calendar?" }, PAGE_WAIT);

    fireEvent.click(screen.getByRole("button", { name: "Add 1 holiday" }));
    const saving = await screen.findByRole("button", { name: "Saving…" }, PAGE_WAIT);
    expect(saving).toBeDisabled();
    expect(saving).toHaveAttribute("aria-busy", "true");
    expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
    const dialog = screen.getByRole("dialog");
    const cancelEvent = new Event("cancel", { cancelable: true });
    fireEvent(dialog, cancelEvent);
    expect(cancelEvent.defaultPrevented).toBe(true);
    expect(
      screen.getByRole("heading", { name: "Add 1 holiday to the calendar?" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("status")).toBeNull();

    resolveUpload(
      jsonResponse({
        created: 1,
        updated: 0,
        skipped: 0,
        holidays: [
          {
            id: "h-1",
            date: "2026-12-25",
            name: "Christmas",
            description: null,
            scope: "all",
            officeIds: [],
          },
        ],
        updates: [],
      }),
    );
    const done = await screen.findByRole("status", {}, PAGE_WAIT);
    await waitFor(() => expect(done).toHaveTextContent("Added 1 holiday"));
  });
});
