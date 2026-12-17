import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { cleanup, fireEvent, screen } from "@testing-library/react";
import { SESSION_ENDED_MESSAGE, resetToastsForTests } from "../components/ui/toastStore";
import {
  PAGE_WAIT,
  XLSX_MIME,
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
 * The bulk upload's post-confirm failure contract: the sheet posts as a raw
 * xlsx under the auth header, and every rejection reaches the owner as the
 * right sentence (413 too large, 422 without rows, 5xx retry, network drop,
 * expired sign-in) without silently losing the attempt.
 */

const DATA = uploadData([], { offices: [] });

let restoreShowModal = (): void => undefined;

beforeAll(() => {
  useApiBase();
});

afterAll(() => {
  clearApiBase();
});

beforeEach(() => {
  installFetchMock();
  resetToastsForTests();
  restoreShowModal = stubShowModal();
});

afterEach(() => {
  restoreFetchMock();
  resetToastsForTests();
  restoreShowModal();
  window.localStorage.clear();
  cleanup();
});

async function confirmOneNewHoliday(): Promise<void> {
  await pickRows();
  await screen.findByRole("heading", { name: "Add 1 holiday to the calendar?" }, PAGE_WAIT);
  fireEvent.click(screen.getByRole("button", { name: "Add 1 holiday" }));
}

describe("AdminHolidayUploadPage: upload rejection mapping", () => {
  it("posts the raw xlsx once, maps a 413 to the split-the-sheet sentence, and retries", async () => {
    answerBulk(() => jsonResponse({ error_code: "PAYLOAD_TOO_LARGE" }, 413));
    renderUploadPage(DATA);
    await screen.findByText("Add Many Holidays at Once", {}, PAGE_WAIT);

    await confirmOneNewHoliday();
    const alert = await screen.findByRole("alert", {}, PAGE_WAIT);
    expect(alert).toHaveTextContent(
      "The sheet is too large. Upload the holidays in two smaller sheets.",
    );
    const posts = sentRequests().filter((r) => r.url.endsWith("/attendance/holidays/bulk"));
    expect(posts).toHaveLength(1);
    expect(posts[0].method).toBe("POST");
    expect(posts[0].headers.get("Authorization")).toBe("Bearer tok-1");
    expect(posts[0].headers.get("Content-Type")).toBe(XLSX_MIME);
    expect(posts[0].body).toBeInstanceOf(File);
    expect((posts[0].body as File).name).toBe("holidays.xlsx");

    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(
      await screen.findByText(/Drag and drop your completed Excel sheet here/, {}, PAGE_WAIT),
    ).toBeInTheDocument();
  });

  it("maps a 5xx to the connection retry sentence and a 422 without rows to the same", async () => {
    answerBulk(() => jsonResponse({ message: "boom" }, 500));
    renderUploadPage(DATA);
    await screen.findByText("Add Many Holidays at Once", {}, PAGE_WAIT);
    await confirmOneNewHoliday();
    expect(await screen.findByRole("alert", {}, PAGE_WAIT)).toHaveTextContent(
      "The sheet could not be uploaded. Check your connection and try again.",
    );
    cleanup();

    answerBulk(() =>
      jsonResponse({ error_code: "ATTENDANCE_HOLIDAY_BULK_INVALID", errors: [] }, 422),
    );
    renderUploadPage(DATA);
    await screen.findByText("Add Many Holidays at Once", {}, PAGE_WAIT);
    await confirmOneNewHoliday();
    expect(await screen.findByRole("alert", {}, PAGE_WAIT)).toHaveTextContent(
      "The sheet could not be uploaded. Check your connection and try again.",
    );
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("shows the network sentence when no response arrives", async () => {
    answerBulk(() => {
      throw new TypeError("offline in tests");
    });
    renderUploadPage(DATA);
    await screen.findByText("Add Many Holidays at Once", {}, PAGE_WAIT);
    await confirmOneNewHoliday();
    expect(await screen.findByRole("alert", {}, PAGE_WAIT)).toHaveTextContent(
      "Could not connect to the server. Please check your internet connection and try again.",
    );
  });

  it("a 401 upload shows the inline failure and the session-ended toast", async () => {
    answerBulk(() => jsonResponse({ error_code: "UNAUTHORIZED" }, 401));
    renderUploadPage(DATA, { withToastHost: true });
    await screen.findByText("Add Many Holidays at Once", {}, PAGE_WAIT);
    await confirmOneNewHoliday();

    expect(
      await screen.findByText(
        "The sheet could not be uploaded. Check your connection and try again.",
        {},
        PAGE_WAIT,
      ),
    ).toBeInTheDocument();
    expect(await screen.findByText(SESSION_ENDED_MESSAGE)).toBeInTheDocument();
  });
});
