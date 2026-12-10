import { describe, expect, it } from "bun:test";
import type { OffCycleLineView } from "./extrasApi";
import {
  extrasTotals,
  fmtSigned,
  nameOf,
  parseSignedMoney,
  recoveryNote,
  repeatPreview,
  rowState,
  salaryChange,
  shiftMonth,
  structureInForce,
  structureMonthlyTotal,
  totalMonthly,
} from "./extrasMath";
import type { SalaryStructureView } from "./payrollViews";

// Extra payments: the amount the admin types, the totals the page shows and
// the warning's salary figure are money, so every case is checked to the paisa.

function line(over: Partial<OffCycleLineView> = {}): OffCycleLineView {
  return {
    id: "l1",
    membershipId: "m1",
    employeeName: "Asha",
    employeeUserId: "u1",
    month: "2026-11",
    label: "Bonus",
    amount: 1000,
    tag: "bonus",
    status: "staged",
    acknowledged: false,
    repeatGroupId: null,
    repeatSummary: null,
    employeeLeftOn: null,
    recoveredAmount: null,
    createdAt: "2026-11-01T00:00:00Z",
    updatedAt: "2026-11-01T00:00:00Z",
    ...over,
  };
}

function recovery(amount: number, recovered: number | null): OffCycleLineView {
  return line({ amount, status: "applied", recoveredAmount: recovered });
}

describe("parseSignedMoney", () => {
  it.each([
    ["5000", 5000],
    ["-500", -500],
    ["−500", -500], // U+2212, what a phone keyboard or paste can give
    ["1,000.50", 1000.5],
    ["  1 000 ", 1000],
    ["₹250", 250],
    ["0.01", 0.01],
    ["-0.5", -0.5],
    ["12.3", 12.3],
  ])("accepts %p as %p", (raw, expected) => {
    expect(parseSignedMoney(raw)).toBe(expected);
  });

  it.each([
    ["zero", "0"],
    ["signed zero", "-0"],
    ["zero with decimals", "0.00"],
    ["three decimals", "1.234"],
    ["double minus", "--5"],
    ["mixed minus signs", "-−5"],
    ["empty", ""],
    ["only whitespace", "   "],
    ["only a sign", "-"],
    ["plus sign", "+5"],
    ["letters", "abc"],
    ["trailing letters", "500rs"],
    ["two dots", "1.2.3"],
    ["bare dot", "."],
    ["no integer part", ".5"],
    ["trailing dot", "5."],
    ["exponent", "1e3"],
    ["eleven digits", "12345678901"],
    ["minus after number", "5-"],
    ["internal minus in a group", "1,-5"],
  ])("rejects %s", (_name, raw) => {
    expect(parseSignedMoney(raw)).toBeNull();
  });

  it("accepts ten digits, the largest size", () => {
    expect(parseSignedMoney("9999999999")).toBe(9999999999);
  });
});

describe("fmtSigned", () => {
  it("shows an earning with the rupee sign and two decimals", () => {
    expect(fmtSigned(5000)).toBe("₹5,000.00");
  });
  it("shows a recovery with a true minus before the rupee sign", () => {
    expect(fmtSigned(-500)).toBe("−₹500.00");
  });
  it("shows zero without a sign", () => {
    expect(fmtSigned(0)).toBe("₹0.00");
  });
  it("rounds a float sum to the paisa", () => {
    expect(fmtSigned(0.1 + 0.2)).toBe("₹0.30");
  });
});

describe("extrasTotals", () => {
  it("is all zero for no lines", () => {
    expect(extrasTotals([])).toEqual({
      earnings: 0,
      recoveries: 0,
      net: 0,
      carried: 0,
    });
  });

  it("handles one earning", () => {
    expect(extrasTotals([line({ amount: 1500.5 })])).toEqual({
      earnings: 1500.5,
      recoveries: 0,
      net: 1500.5,
      carried: 0,
    });
  });

  it("handles one recovery as a positive size with a negative net", () => {
    const t = extrasTotals([line({ amount: -300 })]);
    expect(t.earnings).toBe(0);
    expect(t.recoveries).toBe(300);
    expect(t.net).toBe(-300);
  });

  it("is exact to the paisa where floats drift (0.10 + 0.20)", () => {
    const t = extrasTotals([line({ amount: 0.1 }), line({ amount: 0.2 })]);
    expect(t.earnings).toBe(0.3);
    expect(t.net).toBe(0.3);
  });

  it("is exact over many small lines", () => {
    const lines = Array.from({ length: 100 }, () => line({ amount: 0.1 }));
    expect(extrasTotals(lines).earnings).toBe(10);
  });

  it("nets earnings against recoveries and ignores no line", () => {
    const t = extrasTotals([
      line({ amount: 1000.1 }),
      line({ amount: 250.2 }),
      line({ amount: -100.15 }),
      line({ amount: -0.05 }),
    ]);
    expect(t).toEqual({
      earnings: 1250.3,
      recoveries: 100.2,
      net: 1150.1,
      carried: 0,
    });
  });

  it("sums only what carries to the next salary", () => {
    const t = extrasTotals([
      recovery(-1000, 400), // 600 carried
      recovery(-500, 500), // fully recovered
      recovery(-200, 0), // 200 carried
      line({ amount: -300 }), // staged: nothing carried yet
    ]);
    expect(t.carried).toBe(800);
    expect(t.recoveries).toBe(2000);
  });

  it("never reports a negative carry when more was recovered than owed", () => {
    expect(extrasTotals([recovery(-100, 150)]).carried).toBe(0);
  });
});

describe("recoveryNote", () => {
  it("is null for an earning, even an applied one", () => {
    expect(recoveryNote(line({ amount: 100, status: "applied", recoveredAmount: 0 }))).toBeNull();
  });
  it("is null for a staged recovery", () => {
    expect(recoveryNote(line({ amount: -100, recoveredAmount: null }))).toBeNull();
  });
  it("is null when the deduction is unknown", () => {
    expect(recoveryNote(recovery(-100, null))).toBeNull();
  });
  it("says it was recovered in full", () => {
    expect(recoveryNote(recovery(-500, 500))).toBe("Recovered in full.");
  });
  it("says recovered in full when the deduction exceeds the amount", () => {
    expect(recoveryNote(recovery(-500, 600))).toBe("Recovered in full.");
  });
  it("says nothing was recovered when the deduction is 0", () => {
    expect(recoveryNote(recovery(-500, 0))).toBe(
      "Nothing recovered this month. ₹500.00 will be recovered from the next salary.",
    );
  });
  it("says how much was recovered and how much follows", () => {
    expect(recoveryNote(recovery(-1000, 400.5))).toBe(
      "₹400.50 recovered. ₹599.50 will be recovered from the next salary.",
    );
  });
  it("does not lose a paisa to float error", () => {
    expect(recoveryNote(recovery(-0.3, 0.1))).toBe(
      "₹0.10 recovered. ₹0.20 will be recovered from the next salary.",
    );
  });
});

describe("rowState", () => {
  const group = {
    lastMonth: "2027-04",
    stagedLeft: 3,
    nextStagedMonth: "2026-12",
  };

  it("lets a staged line in an open month be edited and cancelled", () => {
    expect(rowState(line(), false)).toEqual({
      canEdit: true,
      canCancel: true,
      canCancelGroup: false,
      isApplied: false,
    });
  });
  it("locks a staged line when the month is locked", () => {
    const s = rowState(line(), true);
    expect(s.canEdit).toBe(false);
    expect(s.canCancel).toBe(false);
  });
  it("makes an applied line read-only in any month", () => {
    for (const locked of [false, true]) {
      const s = rowState(line({ status: "applied" }), locked);
      expect(s).toEqual({
        canEdit: false,
        canCancel: false,
        canCancelGroup: false,
        isApplied: true,
      });
    }
  });
  it("offers group cancel only with staged lines left and an open month", () => {
    const base = { repeatGroupId: "g1" };
    expect(rowState(line({ ...base, repeatSummary: group }), false).canCancelGroup).toBe(true);
    expect(rowState(line({ ...base, repeatSummary: group }), true).canCancelGroup).toBe(false);
    expect(
      rowState(line({ ...base, repeatSummary: { ...group, stagedLeft: 0 } }), false).canCancelGroup,
    ).toBe(false);
    expect(rowState(line({ ...base, repeatSummary: null }), false).canCancelGroup).toBe(false);
  });
  it("offers no group cancel to a line outside a repeat", () => {
    expect(
      rowState(line({ repeatGroupId: null, repeatSummary: group }), false).canCancelGroup,
    ).toBe(false);
  });
  it("lets an applied member of a repeat cancel the rest, as the group still has staged lines", () => {
    const s = rowState(
      line({ status: "applied", repeatGroupId: "g1", repeatSummary: group }),
      false,
    );
    expect(s.canCancelGroup).toBe(true);
    expect(s.canCancel).toBe(false);
  });
});

describe("shiftMonth and repeatPreview", () => {
  it("crosses the year end in both directions", () => {
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
    expect(shiftMonth("2027-01", -1)).toBe("2026-12");
    expect(shiftMonth("2026-11", 0)).toBe("2026-11");
    expect(shiftMonth("2026-01", 24)).toBe("2028-01");
  });

  it("previews two lines", () => {
    expect(repeatPreview("2026-11", 2, 1000)).toBe(
      "2 lines: November 2026 to December 2026, ₹2,000.00 in total.",
    );
  });
  it("previews twelve lines across the year end", () => {
    expect(repeatPreview("2026-11", 12, 500)).toBe(
      "12 lines: November 2026 to October 2027, ₹6,000.00 in total.",
    );
  });
  it("previews a repeat that starts in January and ends in December", () => {
    expect(repeatPreview("2027-01", 12, 100)).toContain("January 2027 to December 2027");
  });
  it("shows a repeating recovery with the minus sign and exact paise", () => {
    expect(repeatPreview("2026-11", 3, -0.1)).toBe(
      "3 lines: November 2026 to January 2027, −₹0.30 in total.",
    );
  });
  it("does not drift on a fractional amount over twelve months", () => {
    expect(repeatPreview("2026-11", 12, 0.1)).toContain("₹1.20 in total");
  });
});

describe("structureInForce", () => {
  const rev = (effectiveFrom: string): SalaryStructureView => ({
    effectiveFrom,
    lines: [],
    createdAt: "",
    updatedAt: "",
  });

  it("picks the newest revision on or before the anchor, whatever the order", () => {
    const revisions = [rev("2027-01-01"), rev("2026-10-01"), rev("2026-01-01")];
    expect(structureInForce(revisions, "2026-12-01")?.effectiveFrom).toBe("2026-10-01");
  });

  it("has nothing in force before the first revision", () => {
    expect(structureInForce([rev("2027-01-01")], "2026-12-01")).toBeNull();
    expect(structureInForce([], "2026-12-01")).toBeNull();
  });
});

describe("salaryChange", () => {
  it("states a raise in money and percent", () => {
    expect(salaryChange(12000, 10000)).toEqual({ amount: 2000, percent: 20 });
  });
  it("states a cut with a negative amount, and the percent is still a magnitude", () => {
    expect(salaryChange(8000, 10000)).toEqual({ amount: -2000, percent: -20 });
  });
  it("reads a raise from zero in money alone", () => {
    expect(salaryChange(9000, 0)).toEqual({ amount: 9000, percent: null });
  });
  it("is null when either side cannot be read", () => {
    expect(salaryChange(null, 10000)).toBeNull();
    expect(salaryChange(10000, null)).toBeNull();
  });
  it("keeps paise exact", () => {
    expect(salaryChange(10000.5, 9999.99)).toEqual({ amount: 0.51, percent: 0 });
  });
});

describe("structureMonthlyTotal", () => {
  const rev = (effectiveFrom: string, amounts: (string | null)[]): SalaryStructureView => ({
    effectiveFrom,
    lines: amounts.map((amount, i) => ({
      componentId: `c${i}`,
      componentName: `C${i}`,
      amount,
    })),
    createdAt: "",
    updatedAt: "",
  });
  // Deliberately out of order: the GET says oldest first but the helper must not rely on it.
  const structures = [
    rev("2026-10-01", ["30000.00", "10000.50"]),
    rev("2026-01-01", ["20000.00"]),
    rev("2027-01-01", ["50000.00"]),
  ];

  it("uses the newest revision on or before the month's first day", () => {
    expect(structureMonthlyTotal(structures, "2026-11")).toBe(40000.5);
  });
  it("uses a revision that starts exactly on the 1st of the month", () => {
    expect(structureMonthlyTotal(structures, "2026-10")).toBe(40000.5);
  });
  it("keeps the older revision for the month before a change", () => {
    expect(structureMonthlyTotal(structures, "2026-09")).toBe(20000);
  });
  it("switches at the year end", () => {
    expect(structureMonthlyTotal(structures, "2027-01")).toBe(50000);
  });
  it("accepts an ISO timestamp as effectiveFrom", () => {
    expect(structureMonthlyTotal([rev("2026-10-01T00:00:00Z", ["1.00"])], "2026-10")).toBe(1);
  });
  it("is null before any revision, and for no revisions", () => {
    expect(structureMonthlyTotal(structures, "2025-12")).toBeNull();
    expect(structureMonthlyTotal([], "2026-11")).toBeNull();
  });
  it("is null when a line has no usable amount, never a partial sum", () => {
    expect(structureMonthlyTotal([rev("2026-01-01", ["100.00", null])], "2026-11")).toBeNull();
    expect(structureMonthlyTotal([rev("2026-01-01", ["100.00", "abc"])], "2026-11")).toBeNull();
  });
  it("falls back to the computed amount for a formula line", () => {
    const s: SalaryStructureView = {
      effectiveFrom: "2026-01-01",
      lines: [
        {
          componentId: "c",
          componentName: "HRA",
          amount: null,
          computedAmount: "250.10",
        },
      ],
      createdAt: "",
      updatedAt: "",
    };
    expect(structureMonthlyTotal([s], "2026-11")).toBe(250.1);
  });
  it("is exact to the paisa", () => {
    expect(structureMonthlyTotal([rev("2026-01-01", ["0.10", "0.20"])], "2026-11")).toBe(0.3);
  });
  it("does not reorder the caller's array", () => {
    const copy = structures.map((s) => s.effectiveFrom);
    structureMonthlyTotal(structures, "2026-11");
    expect(structures.map((s) => s.effectiveFrom)).toEqual(copy);
  });
});

describe("totalMonthly", () => {
  it("sums the stored amounts, falling back to the BE's computed value", () => {
    expect(
      totalMonthly([
        { componentId: "a", componentName: "Basic salary", amount: "9000.00" },
        { componentId: "b", componentName: "DA", amount: null, computedAmount: "200.00" },
      ]),
    ).toBe(9200);
  });

  it("is exact to the paisa", () => {
    expect(
      totalMonthly([
        { componentId: "a", componentName: "A", amount: "0.10" },
        { componentId: "b", componentName: "B", amount: "0.20" },
      ]),
    ).toBe(0.3);
  });

  it("is null when any line carries no usable value, never a partial sum", () => {
    expect(totalMonthly([])).toBe(0);
    expect(totalMonthly([{ componentId: "a", componentName: "A", computedAmount: "" }])).toBeNull();
    expect(totalMonthly([{ componentId: "a", componentName: "A", amount: "abc" }])).toBeNull();
  });
});

describe("nameOf", () => {
  it("falls back when the name is null or empty", () => {
    expect(nameOf({ employeeName: null })).toBe("Unknown employee");
    expect(nameOf({ employeeName: "Asha" })).toBe("Asha");
  });
});
