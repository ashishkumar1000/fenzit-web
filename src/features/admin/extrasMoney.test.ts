import { describe, expect, it } from "bun:test";
import { parseSignedMoney } from "./extrasMath";

// Amount-field parsing, the grouping rules: commas are accepted only where a
// real thousands/lakh grouping would put them ("5,0" is a typo, not 50).

describe("parseSignedMoney: grouped amounts", () => {
  it.each([
    ["1,000", 1000],
    ["1,00,000", 100000],
    ["12,34,567", 1234567],
    ["1,000.50", 1000.5],
    ["−500", -500],
    ["-1,000", -1000],
    ["−1,00,000.25", -100000.25],
    ["₹ 5,000", 5000],
    ["₹5,000.5", 5000.5],
  ])("accepts %p as %p", (raw, expected) => {
    expect(parseSignedMoney(raw)).toBe(expected);
  });

  it.each([
    ["a lone short group", "5,0"],
    ["single-digit groups", "1,2,3"],
    ["leading comma", ",500"],
    ["trailing comma", "500,"],
    ["zero-padded single groups", "1,0,0,0"],
    ["double comma", "1,,000"],
    ["comma in the decimals", "1,000.5,0"],
    ["comma then nothing but decimals", "1,.50"],
    ["four-digit leading group", "1000,000"],
    ["comma with a rupee sign misplaced", "5,0₹"],
    ["grouped zero", "0,000"],
    ["grouped nonsense text", "1,000abc"],
  ])("refuses %s (%p)", (_why, raw) => {
    expect(parseSignedMoney(raw)).toBeNull();
  });

  it("refuses a grouped amount with three decimals", () => {
    expect(parseSignedMoney("1,000.123")).toBeNull();
  });

  it("refuses more than ten integer digits", () => {
    expect(parseSignedMoney("12345678901")).toBeNull();
  });
});
