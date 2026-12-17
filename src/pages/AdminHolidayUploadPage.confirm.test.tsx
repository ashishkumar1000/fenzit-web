import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { cleanup, fireEvent, screen } from "@testing-library/react";
import type { ExistingHolidayRow } from "../features/admin/holidaysBulkSheet";
import { istToday } from "../features/admin/format";
import {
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
 * The confirm popup's classification and warnings: an override-only sheet
 * says Update, a big batch warns about stale pre-filled rows, past new dates
 * and duplicate names are caught, and the done card tells the truth about
 * renamed vs same-name updates before letting the owner upload another sheet.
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

describe("AdminHolidayUploadPage: confirm classification and warnings", () => {
  it("an override-only sheet says Update, marks Changed, and shows was/description/offices", async () => {
    answerBulk(() => jsonResponse({}));
    renderUploadPage(uploadData([EXISTING_GANDHI]));
    await screen.findByText("Add Many Holidays at Once", {}, PAGE_WAIT);

    await pickRows([
      ["2026-10-02", "Gandhi Jayanti", "Father of the nation", "Head Office, Branch Office"],
    ]);
    expect(
      await screen.findByRole("heading", { name: "Update 1 holiday?" }, PAGE_WAIT),
    ).toBeInTheDocument();
    expect(screen.getByText("1 existing holiday will be updated in place.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Update 1 holiday" })).toBeEnabled();

    const row = screen.getByText("Changed").closest("tr") as HTMLElement;
    expect(row).toHaveTextContent("2026-10-02");
    expect(row).toHaveTextContent("Fri");
    expect(row).toHaveTextContent("Gandhi Jayanti");
    expect(row).toHaveTextContent("Father of the nation");
    expect(row).toHaveTextContent("was: Gandhi Jayanti");
    expect(row).toHaveTextContent("Head Office, Branch Office");

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("heading", { name: "Update 1 holiday?" })).toBeNull();
    expect(
      await screen.findByText(/Drag and drop your completed Excel sheet here/, {}, PAGE_WAIT),
    ).toBeInTheDocument();
    expect(sentRequests()).toHaveLength(0);
  });

  it("warns about a big override batch, a past new date and duplicate names in one year", async () => {
    const existing: ExistingHolidayRow[] = [];
    const rows: Array<Array<string | null>> = [];
    for (let i = 1; i <= 11; i += 1) {
      const date = `2026-01-${String(i).padStart(2, "0")}`;
      existing.push({
        date,
        name: `Old ${i}`,
        description: null,
        scope: "all",
        officeIds: [],
      });
      rows.push([date, `New ${i}`, null, null]);
    }
    rows.push(["2020-01-01", "Old Past", null, null]);
    rows.push(["2027-03-01", "Holi", null, null]);
    rows.push(["2027-03-02", "Holi", null, null]);

    answerBulk(() => jsonResponse({}));
    renderUploadPage(uploadData(existing));
    await screen.findByText("Add Many Holidays at Once", {}, PAGE_WAIT);
    await pickRows(rows);

    expect(
      await screen.findByRole(
        "heading",
        { name: "Add 3 holidays · Update 11 holidays?" },
        PAGE_WAIT,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "3 new holidays will be added · 11 existing holidays will be updated in place.",
      ),
    ).toBeInTheDocument();
    const warnings = screen.getByRole("alert");
    expect(warnings).toHaveTextContent(
      "This sheet would change 11 holidays already on your calendar — if you only meant to add new ones, you may have edited the pre-filled rows by accident.",
    );
    expect(warnings).toHaveTextContent(
      "1 new holiday is for a date already past — double-check the year if that is not intended.",
    );
    expect(warnings).toHaveTextContent(
      '"Holi" appears on 2 dates in 2027 — check those rows are intended.',
    );
    expect(
      screen.getByRole("button", { name: "Add 3 holidays · Update 11 holidays" }),
    ).toBeEnabled();
    expect(screen.getAllByText("Changed")).toHaveLength(11);
  });

  it("does not warn for exactly 10 changed rows (the warning starts above 10)", async () => {
    const existing: ExistingHolidayRow[] = [];
    const rows: Array<Array<string | null>> = [];
    for (let i = 1; i <= 10; i += 1) {
      const date = `2026-01-${String(i).padStart(2, "0")}`;
      existing.push({
        date,
        name: `Old ${i}`,
        description: null,
        scope: "all",
        officeIds: [],
      });
      rows.push([date, `New ${i}`, null, null]);
    }
    answerBulk(() => jsonResponse({}));
    renderUploadPage(uploadData(existing));
    await screen.findByText("Add Many Holidays at Once", {}, PAGE_WAIT);
    await pickRows(rows);

    expect(
      await screen.findByRole("heading", { name: "Update 10 holidays?" }, PAGE_WAIT),
    ).toBeInTheDocument();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByText(/would change 10 holidays/)).toBeNull();
    expect(screen.getByRole("button", { name: "Update 10 holidays" })).toBeEnabled();
    expect(screen.getAllByText("Changed")).toHaveLength(10);
  });

  it("does not warn when the sheet's generated-on stamp is today", async () => {
    answerBulk(() => jsonResponse({}));
    renderUploadPage(uploadData([]));
    await screen.findByText("Add Many Holidays at Once", {}, PAGE_WAIT);
    await pickRows([["2026-12-25", "Christmas", null, null]], {
      generatedOn: istToday(),
    });

    expect(
      await screen.findByRole("heading", { name: "Add 1 holiday to the calendar?" }, PAGE_WAIT),
    ).toBeInTheDocument();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByText(/the calendar may have changed since/)).toBeNull();
  });

  it("warns in the plural when more than one new row is already in the past", async () => {
    answerBulk(() => jsonResponse({}));
    renderUploadPage(uploadData([]));
    await screen.findByText("Add Many Holidays at Once", {}, PAGE_WAIT);
    await pickRows([
      ["2020-01-01", "Past One", null, null],
      ["2020-01-02", "Past Two", null, null],
    ]);

    expect(
      await screen.findByRole("heading", { name: "Add 2 holidays to the calendar?" }, PAGE_WAIT),
    ).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "2 new holidays are for a date already past — double-check the year if that is not intended.",
    );
  });
});
