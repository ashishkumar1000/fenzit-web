import { describe, expect, test } from "bun:test";
import type { ImportRow, RowResult } from "./employeeImportApi";
import {
  EMPTY_REVIEW,
  applyEdit,
  reviewReducer,
  visibleRows,
  type ReviewState,
} from "./importReducer";

const rows: ImportRow[] = [
  { rowNumber: 2, fullName: "Asha Rao", mobile: "9000000001", numericColumns: ["uan"] },
  { rowNumber: 3, fullName: "Bhim Sen", mobile: "9000000002" },
  { rowNumber: 4, fullName: "Cara Das", mobile: "9000000003" },
];

const results: RowResult[] = [
  { rowNumber: 2, status: "ready", issues: [] },
  {
    rowNumber: 3,
    status: "warning",
    issues: [{ column: "Skills", level: "warning", message: "x" }],
  },
  {
    rowNumber: 4,
    status: "error",
    issues: [{ column: "Mobile number", level: "error", message: "y" }],
  },
];

function loaded(): ReviewState {
  return {
    ...EMPTY_REVIEW,
    rows,
    results: new Map(results.map((r) => [r.rowNumber, r])),
    counts: { total: 3, ready: 1, warning: 1, error: 1 },
    fileName: "team.xlsx",
  };
}

describe("reviewReducer", () => {
  test("filters by ready, warning and error without touching the rows", () => {
    const ready = reviewReducer(loaded(), { type: "filtered", filter: "ready" });
    expect(visibleRows(ready).map((r) => r.rowNumber)).toEqual([2]);
    const warnings = reviewReducer(loaded(), { type: "filtered", filter: "warnings" });
    expect(visibleRows(warnings).map((r) => r.rowNumber)).toEqual([3]);
    const errors = reviewReducer(loaded(), { type: "filtered", filter: "errors" });
    expect(visibleRows(errors).map((r) => r.rowNumber)).toEqual([4]);
    expect(visibleRows(reviewReducer(loaded(), { type: "filtered", filter: "all" }))).toHaveLength(
      3,
    );
  });

  test("an edit keeps every column but drops that cell's numeric verdict", () => {
    const next = reviewReducer(loaded(), {
      type: "edited",
      rowNumber: 2,
      column: "uan",
      value: "100123456789",
    });
    const row = next.rows.find((r) => r.rowNumber === 2);
    expect(row?.uan).toBe("100123456789");
    expect(row?.numericColumns).toEqual([]);
    // Untouched rows keep their own verdict.
    expect(next.rows.find((r) => r.rowNumber === 3)?.numericColumns).toBeUndefined();
  });

  test("applyEdit drops only the edited cell's numeric verdict", () => {
    const edited = applyEdit(rows, 2, "uan", "100123456789");
    expect(edited.find((r) => r.rowNumber === 2)?.numericColumns).toEqual([]);
    const other = applyEdit(
      [{ rowNumber: 5, mobile: "9000000009", numericColumns: ["uan", "pan"] }],
      5,
      "mobile",
      "9000000010",
    );
    expect(other[0].numericColumns).toEqual(["uan", "pan"]);
  });

  test("removing a row keeps its place for Undo, and restoring puts it back", () => {
    const removed = reviewReducer(loaded(), { type: "removed", rowNumber: 3 });
    expect(removed.rows.map((r) => r.rowNumber)).toEqual([2, 4]);
    expect(removed.removed?.index).toBe(1);
    const restored = reviewReducer(removed, { type: "restored" });
    expect(restored.rows.map((r) => r.rowNumber)).toEqual([2, 3, 4]);
    expect(restored.removed).toBeNull();
  });

  test("a stale validation response cannot overwrite a newer one", () => {
    const started = reviewReducer(loaded(), { type: "validateStarted", seq: 5 });
    const stale = reviewReducer(started, {
      type: "validated",
      seq: 4,
      results: [],
      counts: { total: 0, ready: 0, warning: 0, error: 0 },
    });
    expect(stale.counts?.total).toBe(3);
  });
});
