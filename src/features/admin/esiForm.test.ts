import { describe, expect, it } from "bun:test";
import {
  ESI_MAX_AMOUNT,
  esiDraftErrors,
  esiDraftToBody,
  esiEffectiveStart,
  esiPolicyForMonth,
  fmtRate,
  isRealDay,
  type EsiDraft,
} from "./esiForm";
import type { PayrollEsiConfigView } from "./payrollViews";

/**
 * The ESI rules' one set of checks. The dialog and the route action both run
 * these, so the boundaries here are the boundaries the wire sees: rates
 * 0–100, a positive ceiling, an exemption from 0 up, the ₹1 crore cap, and
 * a real calendar date.
 */

const draft = (over: Partial<EsiDraft> = {}): EsiDraft => ({
  effectiveFrom: "2027-01-01",
  employeeRate: "0.75",
  employerRate: "3.25",
  wageCeiling: "21000",
  dailyWageExemption: "176",
  wageBase: "basic",
  rounding: "up",
  ...over,
});

const row = (over: Partial<PayrollEsiConfigView> = {}): PayrollEsiConfigView => ({
  effectiveFrom: "2026-09-01",
  covered: true,
  employeeRate: "0.7500",
  employerRate: "3.2500",
  wageCeiling: "21000.00",
  dailyWageExemption: "176.00",
  wageBase: "basic",
  rounding: "up",
  updatedAt: "2026-09-01T00:00:00Z",
  ...over,
});

describe("ESI rules: the happy path", () => {
  it("accepts the government figures and normalises money to 2dp text", () => {
    expect(esiDraftErrors(draft())).toEqual({});
    expect(esiDraftToBody(draft(), true)).toEqual({
      effectiveFrom: "2027-01-01",
      covered: true,
      employeeRate: "0.75",
      employerRate: "3.25",
      wageCeiling: "21000.00",
      dailyWageExemption: "176.00",
      wageBase: "basic",
      rounding: "up",
    });
  });

  it("sends the switch state it was given, not a guessed one", () => {
    expect(esiDraftToBody(draft(), false)?.covered).toBe(false);
  });

  it("moves a mid-month date to the next month's first day, as the run does", () => {
    expect(esiDraftToBody(draft({ effectiveFrom: "2026-12-19" }), true)?.effectiveFrom).toBe(
      "2027-01-01",
    );
  });

  it("accepts the rates' exact edges, 0 and 100", () => {
    expect(esiDraftErrors(draft({ employeeRate: "0", employerRate: "100" }))).toEqual({});
    expect(esiDraftErrors(draft({ employeeRate: "0.0001", employerRate: "100.0000" }))).toEqual({});
  });

  it("accepts an exemption of 0 (the waiver is off)", () => {
    expect(esiDraftErrors(draft({ dailyWageExemption: "0" }))).toEqual({});
  });

  it("accepts ceiling and exemption up to exactly ₹1 crore", () => {
    expect(
      esiDraftErrors(draft({ wageCeiling: ESI_MAX_AMOUNT, dailyWageExemption: ESI_MAX_AMOUNT })),
    ).toEqual({});
  });
});

describe("ESI rules: rates", () => {
  it.each(["100.0001", "101", "-1", "", "0,75", "abc", "1e2"])(
    "refuses the rate %s before anything is sent",
    (rate) => {
      expect(esiDraftErrors(draft({ employeeRate: rate })).employeeRate).toBe(
        "Enter a percentage from 0 to 100, like 0.75.",
      );
    },
  );

  it("checks the employee and employer share independently", () => {
    const errors = esiDraftErrors(draft({ employeeRate: "200", employerRate: "3.25" }));
    expect(errors.employeeRate).toBeTruthy();
    expect(errors.employerRate).toBeUndefined();
  });

  it("returns null body while any rate is invalid", () => {
    expect(esiDraftToBody(draft({ employerRate: "101" }), true)).toBeNull();
  });
});

describe("ESI rules: amounts", () => {
  it("refuses a ceiling of zero or less", () => {
    expect(esiDraftErrors(draft({ wageCeiling: "0" })).wageCeiling).toBe(
      "The wage ceiling must be more than zero.",
    );
    expect(esiDraftErrors(draft({ wageCeiling: "-1" })).wageCeiling).toBe(
      "Enter a valid wage ceiling.",
    );
  });

  it("refuses a ceiling or exemption above ₹1 crore", () => {
    expect(esiDraftErrors(draft({ wageCeiling: "10000000.01" })).wageCeiling).toBe(
      "Enter ₹1,00,00,000 or less.",
    );
    expect(esiDraftErrors(draft({ dailyWageExemption: "10000000.01" })).dailyWageExemption).toBe(
      "Enter ₹1,00,00,000 or less.",
    );
  });

  it("refuses an exemption that is not money", () => {
    expect(esiDraftErrors(draft({ dailyWageExemption: "176.001" })).dailyWageExemption).toBe(
      "Enter a valid daily-wage exemption.",
    );
  });
});

describe("ESI rules: the effective date", () => {
  it.each(["", "2026-13-01", "2026-02-31", "2026-02-29", "01-01-2027", "2027-1-1"])(
    "refuses %s as not a real day",
    (day) => {
      expect(isRealDay(day)).toBe(false);
      expect(esiDraftErrors(draft({ effectiveFrom: day })).effectiveFrom).toBe(
        "Pick the date the new rules start from.",
      );
    },
  );

  it("accepts a leap day and the first of a month", () => {
    expect(isRealDay("2024-02-29")).toBe(true);
    expect(isRealDay("2027-01-01")).toBe(true);
  });
});

describe("ESI policy selection", () => {
  it("uses the revision in force for the month, never a scheduled future one", () => {
    const rows = [row({ effectiveFrom: "2026-09-01" }), row({ effectiveFrom: "2099-01-01" })];
    expect(esiPolicyForMonth(rows, "2026-12-01")?.effectiveFrom).toBe("2026-09-01");
  });

  it("takes the newest revision that has already started", () => {
    const rows = [
      row({ effectiveFrom: "2026-09-01", employeeRate: "0.7500" }),
      row({ effectiveFrom: "2026-11-01", employeeRate: "1.0000" }),
    ];
    expect(esiPolicyForMonth(rows, "2026-12-01")?.employeeRate).toBe("1.0000");
  });

  it("ignores a mid-month revision for that month — the run starts it next month", () => {
    expect(esiPolicyForMonth([row({ effectiveFrom: "2026-12-09" })], "2026-12-01")).toBeNull();
    expect(esiPolicyForMonth([row({ effectiveFrom: "2026-12-09" })], "2027-01-01")).not.toBeNull();
  });

  it("has no policy before the first revision starts", () => {
    expect(esiPolicyForMonth([row({ effectiveFrom: "2027-01-01" })], "2026-12-01")).toBeNull();
  });
});

describe("ESI effective dating", () => {
  it("keeps a first-of-month date", () => {
    expect(esiEffectiveStart("2027-01-01")).toBe("2027-01-01");
  });

  it("moves any later day to the next month start", () => {
    expect(esiEffectiveStart("2026-12-09")).toBe("2027-01-01");
    expect(esiEffectiveStart("2026-12-31")).toBe("2027-01-01");
    expect(esiEffectiveStart("2026-12-02")).toBe("2027-01-01");
  });

  it("rolls December into the next year", () => {
    expect(esiEffectiveStart("2026-12-15")).toBe("2027-01-01");
  });

  it("has no answer for an invalid day", () => {
    expect(esiEffectiveStart("")).toBeNull();
    expect(esiEffectiveStart("2026-02-31")).toBeNull();
  });
});

describe("ESI rate display", () => {
  it("drops trailing zeros and always reads as a percent", () => {
    expect(fmtRate("0.7500")).toBe("0.75%");
    expect(fmtRate("3.2500")).toBe("3.25%");
    expect(fmtRate("12.0000")).toBe("12%");
  });

  it("passes unparseable text through rather than inventing a number", () => {
    expect(fmtRate("n/a")).toBe("n/a");
  });
});
