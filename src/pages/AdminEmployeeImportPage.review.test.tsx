import { describe, expect, it } from "bun:test";
import { fireEvent, screen } from "@testing-library/react";
import { jsonResponse } from "../testing/fetchMock";
import {
  READY_PARSE,
  apiError,
  countsOf,
  errorResult,
  importApi,
  openImportPage,
  rowResult,
  setUpImportPageTests,
  settle,
  uploadSheet,
  wire,
} from "../testing/employeeImportPageKit";

// The review's own live states: a filter applied from a later page has to land
// on a page that exists, a sheet with nothing ready says why the import is
// disabled, and the re-check's two timing edges — while it is pending the old
// counts are stale, and when it fails the page waits for a retry.

setUpImportPageTests();

async function editMobile(value = "9000000099"): Promise<void> {
  fireEvent.click(screen.getByRole("button", { name: "Mobile number, row 2" }));
  const input = screen.getByRole("textbox", { name: "Mobile number, row 2" });
  fireEvent.change(input, { target: { value } });
  fireEvent.keyDown(input, { key: "Enter" });
}

describe("AdminEmployeeImportPage: the review's counts", () => {
  it("a filter on a later page brings the review back to an existing page", async () => {
    await openImportPage();
    const rows = Array.from({ length: 28 }, (_, i) => wire(i + 2));
    const results = [
      ...rows.slice(0, 26).map((r) => rowResult(r.rowNumber, "ready")),
      errorResult(28),
      errorResult(29),
    ];
    await uploadSheet({ rows, results, counts: countsOf(results), ignoredColumns: [] });

    expect(screen.getByText("Showing rows 1–25 of 28")).toBeInTheDocument();
    expect(screen.getByText("3 more rows")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Next page" }));
    expect(screen.getByText("Showing rows 26–28 of 28")).toBeInTheDocument();
    expect(screen.queryByText(/more rows/)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /^Errors/ }));
    expect(screen.queryByText(/more rows/)).not.toBeInTheDocument();
    expect(screen.getByText("Showing rows 1–2 of 2")).toBeInTheDocument();
    expect(screen.getByText("Person 28")).toBeInTheDocument();
    expect(screen.queryByText("Person 3")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: /^All/ }));
    expect(screen.getByText("Showing rows 1–25 of 28")).toBeInTheDocument();
  });

  it("removing the only row on page 2 brings the pager back to page 1", async () => {
    await openImportPage();
    const rows = Array.from({ length: 26 }, (_, i) => wire(i + 2));
    const results = rows.map((r) => rowResult(r.rowNumber, "ready"));
    await uploadSheet({ rows, results, counts: countsOf(results), ignoredColumns: [] });

    fireEvent.click(screen.getByRole("button", { name: "Next page" }));
    expect(screen.getByText("Showing rows 26–26 of 26")).toBeInTheDocument();

    // The page state is still 2; only the render clamp can bring it back.
    fireEvent.click(screen.getByRole("button", { name: "Remove employee in row 27" }));
    expect(screen.queryByText(/more rows/)).not.toBeInTheDocument();
    expect(screen.getByText("Showing rows 1–25 of 25")).toBeInTheDocument();
    expect(screen.getByText("Person 25")).toBeInTheDocument();
  });

  it("no ready rows says why the import is disabled", async () => {
    await openImportPage();
    const rows = [wire(2), wire(3)];
    const results = [errorResult(2), errorResult(3)];
    await uploadSheet({ rows, results, counts: countsOf(results), ignoredColumns: [] });

    expect(screen.getByText(/No employees are ready to be added/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add employees" })).toBeDisabled();
    expect(screen.getByText(/2 rows with errors will be skipped/)).toBeInTheDocument();
  });

  it("a failed re-check keeps the old counts but waits for a retry", async () => {
    await openImportPage();
    await uploadSheet(READY_PARSE);
    importApi.validate = () => apiError(500, "INTERNAL_ERROR");

    await editMobile();
    await settle();

    expect(screen.getByText(/The employee counts may not be correct/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Add 1 employee/ })).toBeDisabled();
    // The old counts are still shown, and the card is not stuck on "Checking…".
    expect(screen.getByText("1 of 500")).toBeInTheDocument();
    expect(screen.queryByText("Checking…")).toBeNull();

    const results = [rowResult(2, "ready")];
    importApi.validate = () => jsonResponse({ results, counts: countsOf(results) });
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await settle();

    expect(screen.getByRole("button", { name: /^Add 1 employee/ })).toBeEnabled();
    expect(screen.queryByText(/The employee counts may not be correct/)).toBeNull();
  });

  it("a pending check marks the counts stale and blocks the import until it lands", async () => {
    await openImportPage();
    await uploadSheet(READY_PARSE);

    await editMobile();

    // The 300 ms debounce has not fired yet: the old counts are labelled stale.
    expect(screen.getByText("Checking…")).toBeInTheDocument();
    expect(screen.getByText("Checking all employee details…")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Add 1 employee/ })).toBeDisabled();

    const results = [rowResult(2, "ready")];
    importApi.validate = () => jsonResponse({ results, counts: countsOf(results) });
    await settle();

    expect(screen.getByRole("button", { name: /^Add 1 employee/ })).toBeEnabled();
    expect(screen.getByText("1 of 500")).toBeInTheDocument();
    expect(screen.queryByText("Checking…")).toBeNull();
  });

  it("names the sheet columns it ignored so nothing disappears silently", async () => {
    await openImportPage();
    const rows = [wire(2), wire(3)];
    const results = rows.map((r) => rowResult(r.rowNumber, "ready"));
    await uploadSheet({
      rows,
      results,
      counts: countsOf(results),
      ignoredColumns: ["Notes", "Laptop serial"],
    });
    expect(
      screen.getByText(
        "We skipped these columns because they are not part of the Excel template: Notes, Laptop serial.",
      ),
    ).toBeInTheDocument();
  });

  it("an empty filter says no employees match and hides the pager", async () => {
    await openImportPage();
    await uploadSheet(READY_PARSE);
    fireEvent.click(screen.getByRole("button", { name: /^Errors/ }));
    expect(screen.getByText("No employees found for this filter.")).toBeInTheDocument();
    expect(screen.queryByRole("navigation", { name: "Employee pages" })).toBeNull();
  });

  it("undoing an inline removal restores the row in its place and says so", async () => {
    await openImportPage();
    const rows = [wire(2), wire(3)];
    const results = rows.map((r) => rowResult(r.rowNumber, "ready"));
    await uploadSheet({ rows, results, counts: countsOf(results), ignoredColumns: [] });
    importApi.validate = () => jsonResponse({ results, counts: countsOf(results) });

    fireEvent.click(screen.getByRole("button", { name: "Remove employee in row 3" }));
    expect(screen.getByText(/Employee in row 3 removed\./)).toBeInTheDocument();
    expect(screen.queryByText("Person 3")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(screen.getByText("Person 3")).toBeInTheDocument();
    expect(screen.getByText("Employee in row 3 restored.")).toBeInTheDocument();
    await settle();
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
