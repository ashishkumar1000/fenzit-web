import { describe, expect, it } from "bun:test";
import { summarise } from "./revisionMath";
import type { SalaryRevisionReportRow } from "./payrollViews";

const row = (overrides: Partial<SalaryRevisionReportRow> = {}): SalaryRevisionReportRow => ({
  userId: "u-a",
  employeeName: "Asha V",
  employeeCode: "EMP-002",
  effectiveFrom: "2026-12-01",
  monthlyGross: "20000.00",
  previousFrom: null,
  previousGross: null,
  ...overrides,
});

describe("summarise: the month's shape", () => {
  it("counts first salaries, raises, reductions and unchanged rows together", () => {
    const summary = summarise([
      row(),
      row({
        userId: "u-b",
        monthlyGross: "12000.00",
        previousFrom: "2026-09-01",
        previousGross: "10000.00",
      }),
      row({
        userId: "u-c",
        monthlyGross: "8000.00",
        previousFrom: "2026-09-01",
        previousGross: "9000.00",
      }),
      row({
        userId: "u-d",
        monthlyGross: "7000.00",
        previousFrom: "2026-09-01",
        previousGross: "7000.00",
      }),
    ]);

    expect(summary).toEqual({
      revisions: 4,
      first: 1,
      raises: 1,
      cuts: 1,
      unchanged: 1,
      // +2000, -1000 and 0 across the three comparable rows.
      net: 1000,
    });
  });

  it("hides the net when one revision in the month cannot be priced", () => {
    const summary = summarise([
      row({ monthlyGross: "12000.00", previousFrom: "2026-09-01", previousGross: "10000.00" }),
      row({
        userId: "u-b",
        monthlyGross: null,
        previousFrom: "2026-09-01",
        previousGross: "9000.00",
      }),
    ]);

    // A total over the rows that happen to add up would understate the month.
    expect(summary.net).toBeNull();
    expect(summary.raises).toBe(1);
  });

  it("hides the net when there is nothing to compare against", () => {
    expect(summarise([row()]).net).toBeNull();
    expect(summarise([]).revisions).toBe(0);
  });

  it("does not sum a row whose replaced salary cannot be read", () => {
    // `previousFrom` is set but the replaced gross is not: Number(null) is 0,
    // which would print the whole new salary as if it were a raise.
    const summary = summarise([
      row({ monthlyGross: "12000.00", previousFrom: "2026-09-01", previousGross: null }),
    ]);

    expect(summary.net).toBeNull();
    expect(summary.raises).toBe(0);
    expect(summary.cuts).toBe(0);
    expect(summary.unchanged).toBe(0);
  });

  it("treats a blank gross as unknown, never as zero", () => {
    const summary = summarise([
      row({ monthlyGross: "", previousFrom: "2026-09-01", previousGross: "10000.00" }),
    ]);

    expect(summary.net).toBeNull();
  });
});
